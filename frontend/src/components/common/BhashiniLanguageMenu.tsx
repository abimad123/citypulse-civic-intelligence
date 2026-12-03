import React, { useEffect, useRef, useState } from 'react';
import { Check, Contrast, Languages, Loader2 } from 'lucide-react';
import { BHASHINI_PLUGIN_URL, INDIAN_LANGUAGES, useLanguage } from '../../context/LanguageContext';
import './BhashiniLanguageMenu.css';

export const BhashiniLanguageMenu: React.FC = () => {
  const { code, lang, setCode, isTranslating } = useLanguage();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement | null>(null);
  const trig = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (ev: PointerEvent) => {
      if (ev.target instanceof Node && !wrap.current?.contains(ev.target)) setOpen(false);
    };
    const keys = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        setOpen(false);
        trig.current?.focus();
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', keys);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', keys);
    };
  }, [open]);

  const choose = (val: string) => {
    setCode(val);
    setOpen(false);
    requestAnimationFrame(() => trig.current?.focus());
  };

  return (
    <div className="bhashini-wrap" ref={wrap} data-bhashini-plugin={BHASHINI_PLUGIN_URL}>
      <button
        ref={trig}
        type="button"
        className="bhashini-trigger"
        title="Translate this page (22 Indian Languages)"
        aria-label={`Translate this page. Current language: ${lang.englishName}.`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls="bhashini-language-panel"
        onClick={() => setOpen((val) => !val)}
      >
        <span className="bhashini-mark" aria-hidden="true"><span>अ</span><span>A</span></span>
        {isTranslating && <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />}
        <span className="bhashini-code">{code}</span>
      </button>
      {open && (
        <div id="bhashini-language-panel" className="bhashini-panel" role="dialog" aria-label="Choose page language">
          <div className="bhashini-panel-head">
            <span>Choose a language</span>
            <span>{INDIAN_LANGUAGES.length - 1} Indian languages</span>
          </div>
          <ul id="bhashini-language-list" className="bhashini-list" aria-label="Available languages">
            {INDIAN_LANGUAGES.map((item) => (
              <li key={item.code}>
                <button
                  type="button"
                  lang={item.code}
                  dir={item.dir}
                  aria-pressed={code === item.code}
                  onClick={() => choose(item.code)}
                >
                  <span>{item.englishName} <span className="bhashini-native">({item.nativeName})</span></span>
                  {code === item.code && <Check aria-hidden="true" className="bhashini-check" />}
                </button>
              </li>
            ))}
          </ul>
          <p className="bhashini-local-note">Offline dictionaries translate common civic labels in 9 languages. Connect BHASHINI v2 for full-page translation.</p>
          <div className="bhashini-attribution">
            <span><Languages aria-hidden="true" />India 22-Language Access</span>
            <span className="bhashini-ready">BHASHINI Ready</span>
          </div>
        </div>
      )}
    </div>
  );
};

export const AccessibilityToolbar: React.FC = () => {
  const { size, setSize, contrast, setContrast } = useLanguage();
  return (
    <div className="a11y-toolbar" role="group" aria-label="Accessibility controls">
      <button type="button" aria-label="Decrease text size" aria-pressed={size === 'small'} onClick={() => setSize('small')}>A−</button>
      <button type="button" aria-label="Reset text size" aria-pressed={size === 'normal'} onClick={() => setSize('normal')}>A</button>
      <button type="button" aria-label="Increase text size" aria-pressed={size === 'large'} onClick={() => setSize('large')}>A+</button>
      <button
        type="button"
        className="a11y-contrast"
        aria-label="Toggle high contrast"
        aria-pressed={contrast}
        onClick={() => setContrast(!contrast)}
      >
        <Contrast aria-hidden="true" />
      </button>
    </div>
  );
};
