import { useEffect, useState } from 'react';

export function IntInput({
  value,
  min,
  max,
  disabled,
  required,
  placeholder,
  className,
  onCommit,
}: {
  value: number;
  min: number;
  max: number;
  disabled?: boolean;
  required?: boolean;
  placeholder?: string;
  className?: string;
  onCommit: (next: number) => void;
}) {
  const maxDigits = Math.max(1, String(Math.abs(max)).length);
  const [draft, setDraft] = useState<string>(() => String(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(String(value));
    }
  }, [value, focused]);

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const digits = e.target.value.replace(/\D/g, '').slice(0, maxDigits);
    setDraft(digits);
    if (digits === '') return;
    const parsed = Number(digits);
    if (parsed >= min && parsed <= max) {
      onCommit(parsed);
    }
  }

  function handleBlur() {
    setFocused(false);
    const trimmed = draft.trim();
    const parsed = Number(trimmed);
    const safe =
      trimmed === '' || Number.isNaN(parsed)
        ? Math.min(max, Math.max(min, value))
        : Math.min(max, Math.max(min, parsed));
    setDraft(String(safe));
    if (safe !== value) {
      onCommit(safe);
    }
  }

  return (
    <input
      type="text"
      inputMode="numeric"
      maxLength={maxDigits}
      disabled={disabled}
      required={required}
      placeholder={placeholder ?? `${min}–${max}`}
      value={draft}
      onFocus={() => setFocused(true)}
      onChange={handleChange}
      onBlur={handleBlur}
      className={className}
    />
  );
}

function normalizeDecimalDraft(raw: string): string {
  // Mantém apenas dígitos e no máximo um separador decimal (vírgula ou ponto)
  const cleaned = raw.replace(/[^\d.,]/g, '');
  let sepSeen = false;
  let sepChar = '';
  let out = '';
  for (const ch of cleaned) {
    if (ch === ',' || ch === '.') {
      if (sepSeen) continue;
      sepSeen = true;
      sepChar = ',';
      out += ',';
    } else {
      out += ch;
    }
  }
  if (!out) return '';
  if (out.startsWith(',')) {
    out = `0${out}`;
  }
  // Remove zeros à esquerda antes de outro dígito (ex.: "050" -> "50", mas mantém "0,5")
  const [intPart, decPart] = out.split(',');
  const normalizedInt = intPart.replace(/^0+(?=\d)/, '');
  return sepChar ? `${normalizedInt || '0'},${decPart ?? ''}` : normalizedInt;
}

export function DecimalInput({
  value,
  min = 0,
  max = 10000000,
  disabled,
  required,
  placeholder,
  className,
  onCommit,
}: {
  value: number;
  min?: number;
  max?: number;
  disabled?: boolean;
  required?: boolean;
  placeholder?: string;
  className?: string;
  onCommit: (next: number) => void;
}) {
  const formatVal = (n: number) =>
    Number.isFinite(n) ? String(n).replace('.', ',') : String(min);

  const [draft, setDraft] = useState<string>(() => formatVal(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(formatVal(value));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, focused]);

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const nextDraft = normalizeDecimalDraft(e.target.value);
    setDraft(nextDraft);
    if (nextDraft === '' || nextDraft.endsWith(',')) return;
    const parsed = Number(nextDraft.replace(',', '.'));
    if (Number.isFinite(parsed) && parsed >= min && parsed <= max) {
      onCommit(parsed);
    }
  }

  function handleBlur() {
    setFocused(false);
    const trimmed = draft.trim().replace(/,$/, '');
    if (trimmed === '') {
      const fallback = min > 0 ? Math.min(max, Math.max(min, value)) : 0;
      setDraft(formatVal(fallback));
      if (fallback !== value) onCommit(fallback);
      return;
    }
    const parsed = Number(trimmed.replace(',', '.'));
    const safe = Number.isFinite(parsed)
      ? Math.min(max, Math.max(min, parsed))
      : Math.min(max, Math.max(min, value));
    setDraft(formatVal(safe));
    if (safe !== value) onCommit(safe);
  }

  return (
    <input
      type="text"
      inputMode="decimal"
      disabled={disabled}
      required={required}
      placeholder={placeholder}
      value={draft}
      onFocus={() => setFocused(true)}
      onChange={handleChange}
      onBlur={handleBlur}
      className={className}
    />
  );
}

