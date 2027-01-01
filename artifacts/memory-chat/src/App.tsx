import SiteFooter from "./components/site-footer";
import { AccountDialog } from "./components/account-button";
import PageSkeleton from "./components/page-skeleton";
import { lazy, Suspense } from "react";
import { Route, Switch, Redirect } from "wouter";
import { account } from "./lib/account";
import AccountPage from "./pages/account";
import HomePage from "./pages/home";

import "./shared-shell.css";

const MathCategoriesPage = lazy(() => import("./pages/math-categories"));
const MathProblemsPage = lazy(() => import("./pages/math-problems"));
const ArithmeticPage = lazy(() => import("./arithmetic-page"));
const NotFound = lazy(() => import("./pages/not-found"));

const Feedback = lazy(() => import("./pages/feedback"));
const LegalPage = lazy(() => import("./pages/legal"));

export default function App() {
  return (
    <>
      <AccountDialog />
      <Suspense fallback={<PageSkeleton />}>
        <Switch>
          <Route path="/">
            {account ? <Redirect to="/math" replace /> : <HomePage />}
          </Route>
          <Route path="/feedback" component={Feedback} />
          <Route path="/rules"><LegalPage page="rules" /></Route>
          <Route path="/privacy"><LegalPage page="privacy" /></Route>
          <Route path="/terms"><LegalPage page="terms" /></Route>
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
        <SiteFooter />
      </Suspense>
    </>
  );
}
