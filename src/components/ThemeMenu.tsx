import { isDark, setTheme, themePref } from '../editor/theme'
import { IconButton, Menu } from './ui'

export function ThemeMenu() {
  return (
    <Menu
      trigger={attrs => (
        <IconButton
          {...attrs}
          icon={isDark() ? 'moon' : 'sun'}
          label="Theme"
        />
      )}
      items={[
        {
          label: 'Light',
          icon: 'sun',
          checked: themePref() === 'light',
          onSelect: () => setTheme('light'),
        },
        {
          label: 'Dark',
          icon: 'moon',
          checked: themePref() === 'dark',
          onSelect: () => setTheme('dark'),
        },
        {
          label: 'System',
          icon: 'desktop',
          checked: themePref() === 'system',
          onSelect: () => setTheme('system'),
        },
      ]}
    />
  )
}
