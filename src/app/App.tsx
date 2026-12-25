import { useMemo } from "react";
import { Admin, CustomRoutes, Resource, localStorageStore, StoreContextProvider, useStore } from "react-admin";
import { Route } from "react-router-dom";
import { ConfigContext } from "../config/context";
import type { AdminConfig } from "../config/adminYaml";
import { createDataProvider } from "../data/dataProvider";
import type { Auth } from "../data/auth";
import { HomePage } from "../pages/HomePage";
import { ListPage } from "../pages/ListPage";
import { RecordPage } from "../pages/RecordPage";
import { AppLayout, THEME_KEY } from "./AppLayout";
import { themeNamed } from "./themes";

const store = localStorageStore("1", "genai-logic-admin"); // the user's choices only: never the yaml, never data

const Themed = ({ config, auth }: { config: AdminConfig; auth: Auth }) => {
  const [chosen] = useStore<string>(THEME_KEY, "");
  const theme = themeNamed(chosen || config.theme);
  const dataProvider = useMemo(() => createDataProvider(config, auth.getToken), [config, auth]);
  return (
    <Admin dataProvider={dataProvider} authProvider={auth.authProvider} requireAuth={!!auth.authProvider} store={store}
      lightTheme={theme.light} darkTheme={theme.dark} defaultTheme="light" layout={AppLayout} dashboard={HomePage}
      title="" disableTelemetry>
      {Object.values(config.resources).map(({ name, label, canCreate, canEdit }) => (
        <Resource key={name} name={name} options={{ label }} list={<ListPage key={name} name={name} />}
          show={<RecordPage key={name} name={name} mode="show" />}
          edit={canEdit ? <RecordPage key={name} name={name} mode="edit" /> : undefined}
          create={canCreate ? <RecordPage key={name} name={name} mode="create" /> : undefined} />
      ))}
      <CustomRoutes><Route path="/Home" element={<HomePage />} /></CustomRoutes>
    </Admin>
  );
};

export const App = (props: { config: AdminConfig; auth: Auth }) => (
  <ConfigContext.Provider value={props.config}>
    <StoreContextProvider value={store}><Themed {...props} /></StoreContextProvider>
  </ConfigContext.Provider>
);
