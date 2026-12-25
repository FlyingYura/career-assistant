import { createContext, useContext } from "react";
import workspace from "./workspace.json";
import tools from "./tools.json";
import discover from "./discover.json";
import profile from "./profile.json";
import professional from "./professional.json";
import experience from "./experience.json";
import editor from "./editor.json";
import navigation from "./navigation.json";
const strings: Record<string, string[]> = {
  ...navigation,
  ...editor,
  ...experience,
  ...professional,
  ...profile,
  ...workspace,
  ...tools,
  ...discover,
};
export const Language = createContext("English");
export const languages = [
  "English",
  "Ukrainian",
  "German",
  "Spanish",
  "Polish",
];
export const locale = (language: string) =>
  ["en", "uk", "de", "es", "pl"][languages.indexOf(language)] || "en";
export function useText(language?: string) {
  const current = useContext(Language);
  const index = languages.indexOf(language || current) - 1;
  return (key: string) => strings[key]?.[index] ?? key;
}
