import { createContext, useContext } from "react";
import { useDataProvider } from "react-admin";
import type { AdminConfig, Resource } from "./adminYaml";
import type { AdminDataProvider } from "../data/dataProvider";

export const ConfigContext = createContext<AdminConfig>(undefined as unknown as AdminConfig);
export const useConfig = () => useContext(ConfigContext);
export const useResourceConfig = (name: string): Resource => useConfig().resources[name];
export const useAdminData = () => useDataProvider<AdminDataProvider>();
