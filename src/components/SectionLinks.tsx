import { ArrowDown } from 'lucide-react';

// In-page navigation must leave the route hash and any shared parameters intact.
function jumpToHeading(id: string) {
  const heading = document.getElementById(id);
  if (!heading) return;
  heading.focus({ preventScroll: true });
  heading.scrollIntoView({ block: 'start' });
}

export function SectionLinks({ items }: { items: ([string, string] | false)[] }) {
  return (
    <nav className="section-links no-print" aria-label="이 페이지에서 바로 가기">
      {items.map(item => item && (
        <button key={item[0]} type="button" onClick={() => jumpToHeading(item[0])}>
          {item[1]} <ArrowDown size={16} aria-hidden="true" />
        </button>
      ))}
    </nav>
  );
}
