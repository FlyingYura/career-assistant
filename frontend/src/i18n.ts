import repository from "./repository.json";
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
import copilot from "./copilot.json";
import briefing from "./briefing.json";
import design from "./design.json";
import guidance from "./guidance.json";
const strings: Record<string, string[]> = {
  ...study,
  ...repository,
  "Interview mode": [
    "Тип співбесіди",
    "Interviewtyp",
    "Tipo de entrevista",
    "Typ rozmowy",
  ],
  Technical: ["Технічна", "Technisch", "Técnica", "Techniczna"],
  HR: ["HR", "HR", "RR. HH.", "HR"],
  Behavioral: ["Поведінкова", "Verhaltensfragen", "Conductual", "Behawioralna"],
  "GitHub project discussion": [
    "Обговорення проєкту GitHub",
    "GitHub-Projekt",
    "Proyecto de GitHub",
    "Projekt GitHub",
  ],
  "Vacancy-specific": [
    "За вакансією",
    "Stellenbezogen",
    "Para la vacante",
    "Dla oferty",
  ],
  "System design": [
    "Проєктування систем",
    "Systemdesign",
    "Diseño de sistemas",
    "Projektowanie systemów",
  ],
  Coding: ["Програмування", "Programmierung", "Programación", "Programowanie"],

  "Change mode": [
    "Змінити режим",
    "Modus wechseln",
    "Cambiar modo",
    "Zmień tryb",
  ],
  "Select a repository in Library first.": [
    "Спочатку виберіть репозиторій у бібліотеці.",
    "Wähle zuerst ein Repository in der Bibliothek.",
    "Selecciona un repositorio en la biblioteca.",
    "Wybierz repozytorium w bibliotece.",
  ],
  "Select a vacancy first.": [
    "Спочатку виберіть вакансію.",
    "Wähle zuerst eine Stelle.",
    "Selecciona una vacante.",
    "Wybierz ofertę.",
  ],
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
  ...copilot,
  ...briefing,
  ...guidance,
  ...design,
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
