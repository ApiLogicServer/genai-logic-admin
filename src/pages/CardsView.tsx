/* A list as cards, for a resource with an image. */
import { Avatar, Box, Card, CardActionArea, CardContent, Typography } from "@mui/material";
import { useNavigate } from "react-router-dom";
import type { Resource } from "../config/adminYaml";
import type { Row } from "../data/dataProvider";
import { nameOf } from "../fields/FieldValue";
import { format, isEmpty, kindOf } from "../fields/kinds";
import { recordPath } from "./ParentPreview";

export const CardsView = ({ resource, rows }: { resource: Resource; rows: Row[] }) => {
  const navigate = useNavigate();
  // plain text only: a link inside a card that is itself a link does not work
  const details = resource.attributes.filter((each) => ![resource.userKey, resource.image, "id"].includes(each.name)
    && each.name.toLowerCase() !== "id" && !each.lookup && !each.hideInList && kindOf(resource.name, each) === "text");
  return (
    <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: "repeat(auto-fill, minmax(210px, 1fr))" }}>
      {rows.map((row) => (
        <Card key={row.id} variant="outlined" data-card={row.id}>
          <CardActionArea onClick={() => navigate(recordPath(resource.name, row.id))} sx={{ height: 1, display: "flex", flexDirection: "column", alignItems: "stretch", justifyContent: "flex-start" }}>
            <Box sx={{ height: 170, display: "grid", placeItems: "center", bgcolor: "action.hover" }}>
              <Avatar variant="square" src={String(row[resource.image!] ?? "")} alt={nameOf(resource, row)}
                sx={{ width: 1, height: 170, fontSize: 48, bgcolor: "transparent", color: "text.disabled" }}
                slotProps={{ img: { style: { objectFit: "contain" } } }}>{nameOf(resource, row).slice(0, 1)}</Avatar>
            </Box>
            <CardContent>
              <Typography sx={{ fontWeight: 600 }}>{nameOf(resource, row)}</Typography>
              {details.filter((each) => !isEmpty(row[each.name])).slice(0, 3).map((each) => (
                <Typography key={each.name} variant="body2" color="textSecondary" noWrap title={each.label}>{format("text", row[each.name])}</Typography>
              ))}
            </CardContent>
          </CardActionArea>
        </Card>
      ))}
    </Box>
  );
};
