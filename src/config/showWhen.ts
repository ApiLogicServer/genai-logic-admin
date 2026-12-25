/*
  show_when: one evaluator for fields and for action buttons, without eval.
  It accepts what SRA accepts for fields, and the expressions our projects use on actions:
      record["EmployeeType"] == "Hourly"          record.Ready != true          isInserting == false
      ["Started", "Submitted"].includes(record["fulfillment_status"])           && || ! ( ) < <= > >=
  An expression it cannot read shows the field, with a console warning: hiding data silently would be worse.
*/
type Row = Record<string, any>;
type Expression = (record: Row, isInserting: boolean) => any;

const TOKEN = /\s*(?:("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|(\d+(?:\.\d+)?)|([A-Za-z_$][\w$]*)|(===|!==|==|!=|<=|>=|&&|\|\||[<>!()[\],.-]))/y;

interface Token { kind: "string" | "number" | "name" | "symbol"; text: string }

const tokenize = (source: string): Token[] => {
  const tokens: Token[] = [];
  const text = source.trim();
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < text.length) {
    const at = TOKEN.lastIndex;
    const match = TOKEN.exec(text);
    if (!match) throw new Error(`unexpected text at "${text.slice(at)}"`);
    const [, string, number, name, symbol] = match;
    if (string !== undefined) tokens.push({ kind: "string", text: string.slice(1, -1).replace(/\\(.)/g, "$1") });
    else if (number !== undefined) tokens.push({ kind: "number", text: number });
    else if (name !== undefined) tokens.push({ kind: "name", text: name });
    else tokens.push({ kind: "symbol", text: symbol });
  }
  return tokens;
};

const COMPARE: Record<string, (a: any, b: any) => boolean> = {
  "==": (a, b) => a == b, "!=": (a, b) => a != b, "===": (a, b) => a === b, "!==": (a, b) => a !== b,
  "<": (a, b) => a < b, "<=": (a, b) => a <= b, ">": (a, b) => a > b, ">=": (a, b) => a >= b,
};
const CONSTANTS: Record<string, any> = { true: true, false: false, null: null, undefined: undefined };

export const compile = (source: string): Expression => {
  const tokens = tokenize(source);
  let next = 0;
  const isSymbol = (text: string) => tokens[next]?.kind === "symbol" && tokens[next].text === text;
  const take = (text: string) => (isSymbol(text) ? (next++, true) : false);
  const expect = (text: string) => { if (!take(text)) throw new Error(`expected ${text}`); };

  const or = (): Expression => {
    let left = and();
    while (take("||")) { const a = left, b = and(); left = (r, i) => a(r, i) || b(r, i); }
    return left;
  };
  const and = (): Expression => {
    let left = comparison();
    while (take("&&")) { const a = left, b = comparison(); left = (r, i) => a(r, i) && b(r, i); }
    return left;
  };
  const comparison = (): Expression => {
    const left = unary();
    const compare = tokens[next]?.kind === "symbol" ? COMPARE[tokens[next].text] : undefined;
    if (!compare) return left;
    next++;
    const right = unary();
    return (r, i) => compare(left(r, i), right(r, i));
  };
  const unary = (): Expression => {
    if (take("!")) { const a = unary(); return (r, i) => !a(r, i); }
    if (take("-")) { const a = unary(); return (r, i) => -a(r, i); }
    return value();
  };
  const value = (): Expression => {
    let result = primary();
    while (isSymbol(".")) { // the one method: .includes(...)
      next++;
      if (tokens[next++]?.text !== "includes") throw new Error("only .includes( ) is supported");
      expect("(");
      const list = result, item = or();
      expect(")");
      result = (r, i) => list(r, i)?.includes?.(item(r, i)) ?? false;
    }
    return result;
  };
  const primary = (): Expression => {
    if (take("(")) { const inner = or(); expect(")"); return inner; }
    if (take("[")) {
      const items: Expression[] = [];
      while (!isSymbol("]")) { items.push(or()); if (!take(",")) break; }
      expect("]");
      return (r, i) => items.map((item) => item(r, i));
    }
    const token = tokens[next++];
    if (!token) throw new Error("the expression ends too soon");
    if (token.kind === "string") return () => token.text;
    if (token.kind === "number") return () => Number(token.text);
    if (token.kind === "name") {
      if (token.text in CONSTANTS) return () => CONSTANTS[token.text];
      if (token.text === "isInserting") return (_, i) => i;
      if (token.text === "record") {
        let column: string | undefined;
        if (take("[")) { if (tokens[next]?.kind === "string") column = tokens[next++].text; expect("]"); }
        else if (take(".") && tokens[next]?.kind === "name") column = tokens[next++].text;
        if (column === undefined) throw new Error('expected record["column"]');
        const name = column;
        return (r) => r?.[name];
      }
    }
    throw new Error(`unexpected "${token.text}"`);
  };

  const result = or();
  if (next < tokens.length) throw new Error(`unexpected "${tokens[next].text}"`);
  return result;
};

const compiled = new Map<string, Expression>();

export const isShown = (showWhen: string | undefined, record: Row, isInserting: boolean): boolean => {
  if (!showWhen) return true;
  let expression = compiled.get(showWhen);
  if (!expression) {
    try { expression = compile(showWhen); }
    catch (error) {
      console.warn(`admin.yaml show_when ignored: ${showWhen} (${(error as Error).message})`);
      expression = () => true;
    }
    compiled.set(showWhen, expression);
  }
  return !!expression(record ?? {}, isInserting);
};
