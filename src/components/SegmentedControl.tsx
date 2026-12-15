import styled from "styled-components";
import { useEffect, useId, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

const Container = styled.div<{ $compact?: boolean }>`
  display: flex;
  flex-wrap: wrap;
  gap: ${(props) => (props.$compact ? "0.2rem" : "0.4rem")};
  width: ${(props) => (props.$compact ? "fit-content" : "100%")};
  max-width: 100%;
  background: var(--bg);
  border: 1px solid var(--line-strong);
  border-radius: ${(props) => (props.$compact ? "999px" : "1rem")};
  padding: ${(props) => (props.$compact ? "0.3rem" : "0.4rem")};
  box-sizing: border-box;

  @media (max-width: 900px) {
    flex-wrap: wrap;
  }
`;

const ToggleButton = styled.button<{ $active: boolean; $locked?: boolean; $compact?: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: ${(props) => (props.$compact ? "0.4rem" : "0.6rem")};
  padding: ${(props) => (props.$compact ? "0.7rem 1.15rem" : "0.8rem 1.6rem")};
  border-radius: ${(props) => (props.$compact ? "999px" : "0.4rem")};
  font-size: 1.4rem;
  font-weight: 500;
  background: ${(props) => (props.$active ? "var(--main)" : "transparent")};
  color: ${(props) => (props.$active ? "var(--bg)" : "var(--main)")};
  opacity: ${(props) => (props.$locked && !props.$active ? 0.62 : 1)};
  cursor: ${(props) => (props.$locked ? "not-allowed" : "pointer")};
  border: none;

  &:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 2px;
  }
  transition: background-color 160ms ease-out, color 160ms ease-out;

  flex: ${(props) => (props.$compact ? "0 1 auto" : "1 1 0")};
  min-width: ${(props) => (props.$compact ? "4.4rem" : "0")};
  justify-content: center;
  white-space: normal;
  text-align: center;
  line-height: 1.25;

  @media (pointer: coarse) {
    min-height: 4.4rem;
  }

  @media (max-width: 900px) {
    font-size: 1.3rem;
    padding: ${(props) => (props.$compact ? "0.8rem 0.9rem" : "0.8rem 0.4rem")};
    min-height: 4.4rem;
  }

  @media (max-width: 380px) {
    padding: ${(props) => (props.$compact ? "0.8rem 0.65rem" : "0.8rem 0.2rem")};
    gap: 0.2rem;
    font-size: 1.25rem;
    min-height: 4.4rem;
  }

  @media (hover: hover) {
    &:hover {
      background: ${(props) =>
        props.$active ? "var(--main)" : props.$locked ? "transparent" : "var(--line)"};
    }
  }
`;

export interface SegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
  locked?: boolean;
  lockLabel?: string;
}

interface Props<T extends string> {
  label: string;
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  lockedHintKey?: string;
  compact?: boolean;
}

const LockedHint = styled.p`
  flex: 0 0 100%;
  width: 100%;
  margin: 0.6rem 0.2rem 0;
  color: var(--text-muted);
  font-size: 1.3rem;
  line-height: 1.4;
`;

const SegmentedControl = <T extends string>({ label, options, value, onChange, disabled = false, lockedHintKey = "a11y.lockedOption", compact = false }: Props<T>) => {
  const { t } = useTranslation();
  const hintId = useId();
  const [lockedHintVisible, setLockedHintVisible] = useState(false);
  const hasLocked = options.some((option) => option.locked);
  const lockedValues = options.filter((option) => option.locked).map((option) => option.value).join(",");
  useEffect(() => {
    setLockedHintVisible(false);
  }, [lockedValues, lockedHintKey, value]);
  const showLockedHint = (value: T) => {
    const option = options.find((entry) => entry.value === value);
    if (option?.locked) setLockedHintVisible(true);
  };
  return (
    <Container role="group" aria-label={label} $compact={compact}>
      {options.map((option) => {
        const active = value === option.value;
        const locked = option.locked ?? false;
        return (
          <ToggleButton
            key={option.value}
            type="button"
            $active={active}
            $locked={locked || disabled}
            $compact={compact}
            disabled={disabled}
            aria-pressed={active && !locked}
            aria-label={locked && !active ? (option.lockLabel ?? (typeof option.label === "string" ? `${option.label} ${t("a11y.premiumOnly")}`.replaceAll(/\s+/g, " ").trim() : undefined)) : undefined}
            aria-describedby={locked && !active && lockedHintVisible ? hintId : undefined}
            onClick={() => {
              if (locked) {
                showLockedHint(option.value);
                return;
              }
              setLockedHintVisible(false);
              onChange(option.value);
            }}
          >
            {option.label}
          </ToggleButton>
        );
      })}
      {hasLocked && (
        <LockedHint id={hintId} role="status" aria-live="polite" hidden={!lockedHintVisible}>
          {t(lockedHintKey)}
        </LockedHint>
      )}
    </Container>
  );
};

export default SegmentedControl;
