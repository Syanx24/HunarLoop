import { Check, Languages, Timer, type LucideIcon } from "lucide-react";
import { allowedLanguages, type Profile, type Skill } from "@/lib/profile";
import { SkillArt, skills, languageNames } from "./skills";

type Option<T> = { id: T; label: string; icon?: LucideIcon; native?: string };
const native: Partial<Record<Profile["language"], string>> = {
  bn: "বাংলা",
  ta: "தமிழ்",
  te: "తెలుగు",
  mr: "मराठी",
  hi: "हिन्दी",
  gu: "ગુજરાતી",
  kn: "ಕನ್ನಡ",
  ml: "മലയാളം",
};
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
              <small aria-hidden="true" lang={String(id)}>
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
  return (
    <fieldset className="skill-picks">
      <legend className="sr-only">Choose a skill</legend>
      <div>
        {skills.map((item) => (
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
  minutes: Profile["minutes"];
};
export function firstLanguage(skill?: Skill) {
  if (skill && allowedLanguages[skill].length === 1)
    return allowedLanguages[skill][0];
}
export function Schedule({
  skill,
  value,
  onChange,
}: {
  skill: Skill;
  value: Preferences;
  onChange: (v: Preferences) => void;
}) {
  return (
    <div className={"schedule schedule-" + skill}>
      <Choices<Profile["language"]>
        compact
        label={
          skill === "dsa" || skill === "aiml"
            ? "Programming language"
            : "Practice language"
        }
        icon={Languages}
        value={value.language}
        items={allowedLanguages[skill].map((id) => ({
          id,
          label: languageNames[id],
          native: native[id],
        }))}
        select={(language) => onChange({ ...value, language })}
      />
      <Choices<Profile["minutes"]>
        compact
        label="Daily goal"
        icon={Timer}
        value={value.minutes}
        items={[
          { id: 5, label: "5 min" },
          { id: 10, label: "10 min" },
          { id: 15, label: "15 min" },
        ]}
        select={(minutes) => onChange({ ...value, minutes })}
      />
    </div>
  );
}
