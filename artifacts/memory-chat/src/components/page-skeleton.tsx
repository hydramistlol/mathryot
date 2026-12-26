import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { descriptions, comingSoonItems, hasTraining } from "../pages/catalog-data";
import SiteHeader from "./site-header";
import "../pages/math-categories.css";
import "./page-skeleton.css";

export function Skeleton({ className = "" }: { className?: string }) {
  return <span aria-hidden="true" className={`skeleton ${className}`} />;
}

export default function PageSkeleton() {
  const [path] = useLocation();
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setVisible(true), 200);
    return () => clearTimeout(timer);
  }, []);

  const catalog = path === "/math";
  const arithmetic = path === "/math/arithmetic";
  return (
    <main className="memory-page masikov-refined">
      <SiteHeader />
      <span className="sr-only" role="status">Загрузка страницы</span>
      {visible && (
        <div aria-hidden="true" className={catalog ? "math-categories-content" : "loading-content"}>
          {catalog ? (
            <>
              <h1 className="relative w-fit"><span className="invisible">Математика</span><Skeleton className="absolute inset-x-0 inset-y-1" /></h1>
              {hasTraining() && <div className="phone-resume" />}
              <div className="math-categories-grid pointer-events-none">
                {Object.values(descriptions).map(description => (
                  <div key={description} className="math-category-card math-category-card-active">
                    <span className="math-category-card-mark relative"><Skeleton className="absolute inset-0" /></span>
                    <span className="math-category-card-title relative w-1/3">
                      <span className="invisible">А</span><Skeleton className="absolute inset-x-0 inset-y-1" />
                    </span>
                    <span className="math-category-card-description relative">
                      <span className="invisible">{description}</span>
                      <Skeleton className="absolute inset-x-0 top-1 bottom-1" />
                    </span>
                  </div>
                ))}
                {comingSoonItems.map(key => (
                  <div key={key} className="math-category-card math-category-card-soon">
                    <Skeleton className="h-4 w-16" />
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className={arithmetic ? "loading-arithmetic" : ""}>
              <div className="grid gap-4">
                <Skeleton className="h-12" />
                <Skeleton className="h-48" />
                <Skeleton className="h-36" />
              </div>
              {arithmetic && <Skeleton className="h-64" />}
            </div>
          )}
        </div>
      )}
    </main>
  );
}
