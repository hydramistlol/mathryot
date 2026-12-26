import PageSkeleton from "./components/page-skeleton";
import { lazy, Suspense } from "react";
import { Route, Switch } from "wouter";
import HomePage from "./pages/home";

import "./shared-shell.css";

const MathCategoriesPage = lazy(() => import("./pages/math-categories"));
const MathProblemsPage = lazy(() => import("./pages/math-problems"));
const ArithmeticPage = lazy(() => import("./arithmetic-page"));
const NotFound = lazy(() => import("./pages/not-found"));

export default function App() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Switch>
        <Route path="/" component={HomePage} />
        <Route path="/math" component={MathCategoriesPage} />
        <Route path="/math/tasks" component={MathProblemsPage} />
        <Route path="/math/arithmetic" component={ArithmeticPage} />
        <Route component={NotFound} />
      </Switch>
    </Suspense>
  );
}
