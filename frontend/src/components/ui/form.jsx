import { Children, cloneElement, isValidElement, useRef } from 'react';
import { Paperclip, Search, X } from 'lucide-react';
import { fmtBytes } from '../../lib/format';

/** Label, control, hint and error of one form field. The control is marked invalid when there is an error. */
export function Field({ label, required, hint, error, children, className = '' }) {
  const control = Children.map(children, (c) => (error && isValidElement(c) ? cloneElement(c, { 'aria-invalid': true }) : c));
  return (
    <label className={`block min-w-0 ${className}`}>
      <span className="block mb-1.5 text-[13px] leading-[18px] font-bold text-ink-2">
        {label}
        {required && <span className="ml-0.5 text-bad" aria-hidden>*</span>}
      </span>
      {control}
      {hint && !error && <span className="block mt-1.5 text-[13px] leading-[18px] text-ink-3">{hint}</span>}
      {error && <span role="alert" className="block mt-1.5 text-[13px] leading-[18px] text-bad">{error}</span>}
    </label>
  );
}

/** Group of fields on a tinted strip at the top of a panel, such as filters or a short entry form. */
export function FormStrip({ as: As = 'div', className = '', children, ...rest }) {
  return <As className={`px-5 py-4 border-b border-line bg-subtle ${className}`} {...rest}>{children}</As>;
}

export function SearchInput({ value, onChange, className = '', ...rest }) {
  const ref = useRef(null);
  return (
    <span className={`relative block ${className}`}>
      <Search size={16} className="absolute left-3 top-[11px] text-ink-3 pointer-events-none" aria-hidden />
      <input ref={ref} type="text" className="input pl-9 pr-9" value={value} onChange={(e) => onChange(e.target.value)} {...rest} />
      {value && (
        <button type="button" className="absolute right-1 top-1 flex items-center justify-center size-[30px] rounded-xs text-ink-3 hover:text-ink hover:bg-steel-50" onClick={() => { onChange(''); ref.current?.focus(); }} aria-label="Clear search">
          <X size={15} />
        </button>
      )}
    </span>
  );
}

/** File picker that shows the chosen file. Change its `key` to reset it. Place inside a Field. */
export function FileInput({ file, onChange, accept }) {
  return (
    <span className="relative flex items-center h-[38px] rounded-xs border border-line-strong bg-white overflow-hidden transition-colors duration-100 hover:border-brand-500 focus-within:border-brand-600 focus-within:shadow-[0_0_0_3px_rgb(40_87_125/0.18)]">
      <span className="flex items-center gap-1.5 h-full px-3 border-r border-line bg-brand-50 text-[13px] font-bold text-brand-700 whitespace-nowrap"><Paperclip size={14} aria-hidden />Choose file</span>
      <span className={`px-3 text-[13px] truncate ${file ? 'text-ink' : 'text-ink-3'}`}>{file ? `${file.name} (${fmtBytes(file.size)})` : 'No file selected'}</span>
      <input type="file" accept={accept} className="absolute inset-0 opacity-0 cursor-pointer" onChange={(e) => onChange(e.target.files[0] || null)} />
    </span>
  );
}

/** Two or more exclusive choices shown as bordered options: options = [[value, label, hint]]. */
export function ChoiceGroup({ legend, name, options, value, onChange }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-[13px] leading-[18px] font-bold text-ink-2">{legend}</legend>
      <div className="grid sm:grid-cols-2 gap-3">
        {options.map(([v, l, h]) => (
          <label key={v} className={`flex items-start gap-2.5 rounded-xs border px-3 py-2.5 cursor-pointer transition-colors duration-100 ${value === v ? 'border-brand-600 bg-brand-50 shadow-[inset_0_0_0_1px_var(--color-brand-600)]' : 'border-line-strong bg-white hover:border-brand-500'}`}>
            <input type="radio" name={name} value={v} checked={value === v} onChange={() => onChange(v)} className="mt-[3px] accent-brand-600" />
            <span>
              <span className="block font-bold text-ink">{l}</span>
              {h && <span className="block text-[13px] text-ink-3">{h}</span>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Buttons at the end of a form. */
export function FormActions({ className = '', children }) {
  return <div className={`flex flex-wrap justify-end gap-2.5 ${className}`}>{children}</div>;
}
