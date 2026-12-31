import { Moon, Sun } from 'lucide-react';
import { useThemeStore } from '../../stores/theme.store';
import { Button } from './Button';

export function ThemeToggle() {
  const { theme, toggleTheme } = useThemeStore();
  const nextTheme = theme === 'light' ? 'dark' : 'light';

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      onClick={toggleTheme}
      aria-label={`Switch to ${nextTheme} mode`}
      title={`Switch to ${nextTheme} mode`}
    >
      {theme === 'light' ? (
        <Moon className="h-4 w-4" aria-hidden="true" />
      ) : (
        <Sun className="h-4 w-4" aria-hidden="true" />
      )}
    </Button>
  );
}
