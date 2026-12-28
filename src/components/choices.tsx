import { Check, Languages, type LucideIcon } from "lucide-react";
import { allowedLanguages, spokenLanguages, type Profile, type Skill, type SpokenLanguage } from "@/lib/profile";
import { SkillArt, skillCards, languageNames } from "./skills";
import { useLocale } from "./locale";
import { onboardingText } from "@/lib/entry-onboarding";
import { htmlLanguage, nativeNames } from "@/lib/languages";

type Option<T> = { id: T; label: string; icon?: LucideIcon; native?: string };
function nativeLabel(id: Profile["language"]) {
  if (id === "en" || id === "hinglish" || !(id in nativeNames)) return;
  return nativeNames[id as SpokenLanguage];
}
export function Choices<T extends number | string>({
  label,
  value,
  items,
  select,
  compact = false,
  icon: Icon,
}: {
  label: string;
  value?: T;
  items: readonly Option<T>[];
  select: (id: T) => void;
  compact?: boolean;
  icon?: LucideIcon;
}) {
  return (
    <fieldset className={"picks" + (compact ? " compact-picks" : "")}>
      <legend className={compact ? "" : "sr-only"}>
        {Icon && <Icon size={19} aria-hidden />}
        {label}
      </legend>
      <div>
        {items.map(({ id, label: text, icon: Symbol, native }) => (
          <label key={id}>
            <input
              className="sr-only"
              type="radio"
              name={label}
              value={id}
              checked={id === value}
              onChange={() => select(id)}
              required
            />
            {Symbol && (
              <span className="symbol">
                <Symbol size={22} aria-hidden />
              </span>
            )}
            {text}
            {compact && items.length === 1 && (
              <Check size={17} aria-hidden="true" />
            )}
            {native && (
              <small aria-hidden="true" lang={htmlLanguage(String(id))} dir="auto">
                {native}
              </small>
            )}
            {!compact && (
              <span className="picked">
                {id === value && <Check size={16} aria-hidden />}
              </span>
            )}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function SkillPicker({
  skill,
  select,
}: {
  skill?: Skill;
  select: (id: Skill) => void;
}) {
  const { locale } = useLocale();
  return (
    <fieldset className="skill-picks">
      <legend className="sr-only">{onboardingText[locale].chooseSkill}</legend>
      <div>
        {skillCards(locale).map((item) => (
          <label key={item.id} className={"tone-" + item.id}>
            <input
              className="sr-only"
              type="radio"
              required
              name="skill"
              value={item.id}
              checked={skill === item.id}
              onChange={() => select(item.id)}
            />
            <span className="picked">
              {skill === item.id && <Check size={15} aria-hidden />}
            </span>
            <SkillArt skill={item.id} />
            {item.name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export type Preferences = {
  language?: Profile["language"];
};
export function firstLanguage(skill?: Skill) {
  if (skill && allowedLanguages[skill].length === 1)
    return allowedLanguages[skill][0];
}
export function AppLanguageChoices({
  value,
  onChange,
}: {
  value: SpokenLanguage;
  onChange: (language: SpokenLanguage) => void;
}) {
  const { t } = useLocale();
  return (
    <div className="schedule schedule-display">
      <Choices
        compact
        label={t("App language")}
        icon={Languages}
        value={value}
        items={spokenLanguages.map((id) => ({
          id,
          label: languageNames[id],
          native: nativeLabel(id),
        }))}
        select={onChange}
      />
    </div>
  );
}

export function LanguagePicker({
  skill,
  value,
  onChange,
}: {
  skill: Skill;
  value: Preferences;
  onChange: (v: Preferences) => void;
}) {
  const { locale } = useLocale();
  const t = onboardingText[locale];
  return (
    <div className={"schedule schedule-" + skill}>
      <Choices<Profile["language"]>
        compact
        label={
          skill === "dsa" || skill === "aiml"
            ? t.codeLanguage
            : t.practiceLanguage
        }
        icon={Languages}
        value={value.language}
        items={allowedLanguages[skill].map((id) => ({
          id,
          label: languageNames[id],
          native: nativeLabel(id),
        }))}
        select={(language) => onChange({ ...value, language })}
      />
    </div>
  );
}
