import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

export function PasswordField({ id, autoComplete, ...inputProps }) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-[13px] font-label font-medium text-ink">
        Kata sandi
      </label>
      <div className="relative">
        <input
          {...inputProps}
          id={id}
          name="password"
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          className="w-full h-10 rounded-md border border-hairline bg-surface pl-3 pr-12 text-sm text-ink focus:outline-none focus:border-utm"
        />
        <button
          type="button"
          disabled={inputProps.disabled}
          onClick={() => setVisible(!visible)}
          aria-label={visible ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
          className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-md text-muted hover:text-utm focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-utm"
        >
          {visible ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
        </button>
      </div>
    </div>
  );
}
