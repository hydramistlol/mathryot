import { AccountDialog } from "./components/account-button";
import PageSkeleton from "./components/page-skeleton";
import { lazy, Suspense } from "react";
import { Route, Switch, Redirect } from "wouter";
import { account } from "./lib/account";
import SiteHeader from "./components/site-header";
import { usePageTitle } from "./use-page-title";
import AccountPage from "./pages/account";
import HomePage from "./pages/home";

import "./shared-shell.css";

const MathCategoriesPage = lazy(() => import("./pages/math-categories"));
const MathProblemsPage = lazy(() => import("./pages/math-problems"));
const ArithmeticPage = lazy(() => import("./arithmetic-page"));
const NotFound = lazy(() => import("./pages/not-found"));

function RulesPage() {
  usePageTitle("Правила сайта");
  return (
    <main className="memory-page masikov-refined">
      <SiteHeader />
      <section className="account-page">
        <h1>Правила сайта</h1>
      </section>
    </main>
  );
}

export default function App() {
  return (
    <>
      <AccountDialog />
      <Suspense fallback={<PageSkeleton />}>
        <Switch>
          <Route path="/">
            {account ? <Redirect to="/math" replace /> : <HomePage />}
          </Route>
          <Route path="/rules" component={RulesPage} />
          <Route path="/profile">
            {account ? <AccountPage /> : <Redirect to="/" replace />}
          </Route>
          <Route path="/statistics">
            {account ? <AccountPage stats /> : <Redirect to="/" replace />}
          </Route>
          <Route path="/math" component={MathCategoriesPage} />
          <Route path="/math/tasks" component={MathProblemsPage} />
          <Route path="/math/arithmetic" component={ArithmeticPage} />
          <Route component={NotFound} />
        </Switch>
      </Suspense>
    </>
  );
}
