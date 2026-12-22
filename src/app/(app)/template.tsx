// Remounts on every navigation (unlike the layout), so each screen's blocks
// arrive one after another. The motion lives in globals.css (".page-enter").
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-enter">{children}</div>;
}
