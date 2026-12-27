/** A new screen eases in. Next.js makes this again for each part of the studio, not for each address. */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-in h-full">{children}</div>
}
