export function PagePlaceholder({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="p-8 md:p-12">
      <h1 className="text-3xl font-bold tracking-tight text-text-primary">{title}</h1>
      <p className="mt-2 text-text-secondary">{description}</p>
      <div className="mt-8 rounded-card border border-border-primary bg-surface-light p-6 text-center">
        <p className="text-sm text-text-muted">Placeholder — to be implemented in Session 03+.</p>
      </div>
    </div>
  );
}
