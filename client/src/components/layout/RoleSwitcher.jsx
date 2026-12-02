import * as Select from '@radix-ui/react-select';


export function RoleSwitcher({ options, activeRole }) {
  return (
    <Select.Group
      onKeyDown={(event) => {
        // Radix has selected the option. Stop Enter from clicking the dialog's focused button.
        if (event.key === 'Enter') event.preventDefault();
      }}
    >
      <Select.Label className="px-2.5 pt-2 pb-1 text-xs font-label font-medium text-muted">
        Peran demo
      </Select.Label>
      {options.map((role) => {
        const isActive = activeRole === role.key;
        return (
          <Select.Item
            key={role.key}
            value={role.key}
            disabled={isActive || role.disabled}
            className="px-2.5 py-2 rounded-sm text-xs text-ink cursor-pointer select-none outline-none data-[highlighted]:bg-utm-soft data-[highlighted]:text-utm data-[disabled]:text-muted data-[disabled]:cursor-default"
          >
            <Select.ItemText>
              {isActive ? `${role.label} (aktif)` : role.label}
            </Select.ItemText>
          </Select.Item>
        );
      })}
    </Select.Group>
  );
}
