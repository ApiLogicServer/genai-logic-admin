/* A list as cards: the picture if the resource has one, the name, and the first few values. */
import { useState } from "react";
import { Box, Card, CardActionArea, CardContent, Typography } from "@mui/material";
import { useNavigate } from "react-router-dom";
import { useConfig } from "../config/context";
import type { Attribute, Resource } from "../config/adminYaml";
import { PARENTS, type Row } from "../data/dataProvider";
import { nameOf } from "../fields/FieldValue";
import { format, isEmpty, kindOf } from "../fields/kinds";
import { recordPath } from "./ParentPreview";

/** no picture, or one that does not load, takes no space: the card then starts with the name */
const Picture = ({ src, alt }: { src: string; alt: string }) => {
  const [failed, setFailed] = useState(false);
  return failed ? null : (
    <Box sx={{ height: 170, bgcolor: "action.hover" }}>
      <Box component="img" src={src} alt={alt} onError={() => setFailed(true)} sx={{ width: 1, height: 170, display: "block", objectFit: "contain" }} />
    </Box>
  );
};

export const CardsView = ({ resource, rows }: { resource: Resource; rows: Row[] }) => {
  const navigate = useNavigate();
  const config = useConfig();
  // the yaml's image, or else a column whose values are addresses of images
  const image = resource.image ?? resource.attributes.find((each) => !each.hideInList && kindOf(resource.name, each) === "image")?.name;
  // values are plain text: a link inside a card that is itself a link does not work
  const listed = resource.attributes.filter((each) => ![resource.userKey, image, "id"].includes(each.name)
    && each.name.toLowerCase() !== "id" && !each.hideInList);
  // under a picture, text says enough by itself; with no picture, any value will do, with its label
  const details = image ? listed.filter((each) => !each.lookup && kindOf(resource.name, each) === "text")
    : listed.filter((each) => !["image", "password", "textarea"].includes(kindOf(resource.name, each)));
  const valueOf = (row: Row, each: Attribute) => {
    const parent = each.lookup && row[PARENTS]?.[each.lookup.name];
    return parent ? nameOf(config.resources[each.lookup!.resource], parent) : format(kindOf(resource.name, each), row[each.name]);
  };
  return (
    <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: "repeat(auto-fill, minmax(210px, 1fr))" }}>
      {rows.map((row) => (
        <Card key={row.id} variant="outlined" data-card={row.id}>
          <CardActionArea onClick={() => navigate(recordPath(resource.name, row.id))} sx={{ height: 1, display: "flex", flexDirection: "column", alignItems: "stretch", justifyContent: "flex-start" }}>
            {image && !isEmpty(row[image]) && <Picture key={String(row[image])} src={String(row[image])} alt={nameOf(resource, row)} />}
            <CardContent>
              <Typography sx={{ fontWeight: 600 }}>{nameOf(resource, row)}</Typography>
              {details.filter((each) => !isEmpty(row[each.name])).slice(0, 3).map((each) => (
                <Typography key={each.name} variant="body2" color="textSecondary" noWrap title={each.label}>
                  {image ? "" : `${each.label}: `}{valueOf(row, each)}</Typography>
              ))}
            </CardContent>
          </CardActionArea>
        </Card>
      ))}
    </Box>
  );
};
