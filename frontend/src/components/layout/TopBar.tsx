import { BackgroundStatus } from './BackgroundStatus';
import { SearchField } from './SearchField';

/** Search on narrow screens, where there is no sidebar. */
export function TopBar() {
  return (
    <header className="md:hidden shrink-0 flex items-center gap-4 h-14 px-4 pt-2">
      <SearchField />
      <BackgroundStatus />
    </header>
  );
}
