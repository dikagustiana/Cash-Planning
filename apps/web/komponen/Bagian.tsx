export function Bagian({ judul, kanan, children, className = '', id }: { judul: React.ReactNode; kanan?: React.ReactNode; children: React.ReactNode; className?: string; id?: string }) {
  return (
    <section className={`panel p-3 min-w-0 ${className}`} id={id}>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <h2 className="judul-bagian">{judul}</h2>
        {kanan && <div className="flex flex-wrap items-center gap-2">{kanan}</div>}
      </div>
      {children}
    </section>
  );
}

export function Kosong({ children }: { children: React.ReactNode }) {
  return <p className="redup text-xs py-2">{children}</p>;
}
