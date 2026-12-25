import { createContext, useContext } from "react";
import workspace from "./workspace.json";
import tools from "./tools.json";
import discover from "./discover.json";
import profile from "./profile.json";
import professional from "./professional.json";
import experience from "./experience.json";
import editor from "./editor.json";
import navigation from "./navigation.json";
import study from "./study.json";
const strings: Record<string, string[]> = {
  ...study,
  "Change topic": [
    "Змінити тему",
    "Thema wechseln",
    "Cambiar tema",
    "Zmień temat",
  ],
  "Last vs previous": [
    "Зміна за останню спробу",
    "Zur vorherigen Antwort",
    "Última frente a anterior",
    "Zmiana od poprzedniej",
  ],
  answer: ["відповідь", "Antwort", "respuesta", "odpowiedź"],
  answers: ["відповідей", "Antworten", "respuestas", "odpowiedzi"],
  Covered: ["Розкрито", "Abgedeckt", "Aspectos cubiertos", "Omówiono"],
  Missing: ["Бракує", "Fehlende Punkte", "Falta", "Brakuje"],
  Tip: ["Порада", "Tipp", "Consejo", "Wskazówka"],
  "Loading question…": [
    "Завантаження запитання…",
    "Frage wird geladen…",
    "Cargando pregunta…",
    "Ładowanie pytania…",
  ],
  "Scoring…": ["Оцінювання…", "Bewertung läuft…", "Evaluando…", "Ocenianie…"],
  "Microphone blocked. Allow access in your browser or type your answer.": [
    "Мікрофон заблоковано. Дозвольте доступ у браузері або введіть відповідь.",
    "Mikrofon blockiert. Erlaube den Zugriff im Browser oder tippe deine Antwort.",
    "Micrófono bloqueado. Permite el acceso en tu navegador o escribe tu respuesta.",
    "Mikrofon zablokowany. Zezwól na dostęp w przeglądarce lub wpisz odpowiedź.",
  ],
  "Choose a topic or let the interviewer pick a question.": [
    "Виберіть тему або дозвольте інтерв’юеру обрати запитання.",
    "Wähle ein Thema oder lass eine Frage auswählen.",
    "Elige un tema o deja que el entrevistador elija una pregunta.",
    "Wybierz temat lub pozwól prowadzącemu wybrać pytanie.",
  ],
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
