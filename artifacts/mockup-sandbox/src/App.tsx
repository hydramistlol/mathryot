import { useEffect, useState, type ComponentType } from "react";

import { modules as discoveredModules } from "./.generated/mockup-components";

type ModuleMap = Record<string, () => Promise<Record<string, unknown>>>;

function _resolveComponent(
  mod: Record<string, unknown>,
  name: string,
): ComponentType | undefined {
  const fns = Object.values(mod).filter(
    (v) => typeof v === "function",
  ) as ComponentType[];
  return (
    (mod.default as ComponentType) ||
    (mod.Preview as ComponentType) ||
    (mod[name] as ComponentType) ||
    fns[fns.length - 1]
  );
}

function PreviewRenderer({
  componentPath,
  loader,
}: {
  componentPath: string;
  loader: ModuleMap[string];
}) {
  const [Component, setComponent] = useState<ComponentType | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    setComponent(null);
    setError(null);

    async function loadComponent(): Promise<void> {
      try {
        const mod = await loader();
        if (cancelled) {
          return;
        }
        const name = componentPath.split("/").pop()!;
        const comp = _resolveComponent(mod, name);
        if (!comp) {
          setError(
            `No exported React component found in ${componentPath}.tsx\n\nMake sure the file has at least one exported function component.`,
          );
          return;
        }
        setComponent(() => comp);
      } catch (e) {
        if (cancelled) {
          return;
        }

        const message = e instanceof Error ? e.message : String(e);
        setError(`Failed to load preview.\n${message}`);
      }
    }

    void loadComponent();

    return () => {
      cancelled = true;
    };
  }, [componentPath, loader]);

  if (error) {
    return (
      <pre className="p-8 font-sans text-destructive">
        {error}
      </pre>
    );
  }

  if (!Component) return null;

  return <Component />;
}

function getBasePath(): string {
  return import.meta.env.BASE_URL.replace(/\/$/, "");
}

function getPreviewExamplePath(): string {
  const basePath = getBasePath();
  return `${basePath}/preview/ComponentName`;
}

function Gallery() {
  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-8">
      <div className="text-center max-w-md">
        <h1 className="text-2xl font-semibold text-foreground mb-3">
          Component Preview Server
        </h1>
        <p className="text-muted-foreground mb-4">
          This server renders individual components for the workspace canvas.
        </p>
        {Object.keys(discoveredModules).length === 0 ? (
          <p className="text-sm text-muted-foreground">Нет доступных макетов.</p>
        ) : (
          <p className="text-sm text-muted-foreground">
            Адрес предпросмотра{" "}
            <code className="bg-muted px-1.5 py-0.5 rounded text-foreground">
              {getPreviewExamplePath()}
            </code>
          </p>
        )}
      </div>
    </div>
  );
}

function getPreviewPath(): string | null {
  const basePath = getBasePath();
  const { pathname } = window.location;
  const local =
    basePath && pathname.startsWith(basePath)
      ? pathname.slice(basePath.length) || "/"
      : pathname;
  const match = local.match(/^\/preview\/(.+)$/);
  return match ? match[1] : null;
}

function App() {
  const previewPath = getPreviewPath();

  if (previewPath) {
    const loader = discoveredModules[`./components/mockups/${previewPath}.tsx`];
    if (loader) return <PreviewRenderer componentPath={previewPath} loader={loader} />;

    return (
      <main className="min-h-screen bg-background flex items-center justify-center p-8">
        <div className="text-center max-w-md">
          <h1 className="text-2xl font-semibold text-foreground mb-3">Макет недоступен</h1>
          <p className="text-muted-foreground mb-4">Этот макет был удалён или адрес предпросмотра изменился.</p>
          <a className="text-foreground underline underline-offset-2" href={`${getBasePath()}/`}>
            Вернуться в галерею
          </a>
        </div>
      </main>
    );
  }

  return <Gallery />;
}

export default App;
