import { BrowserRouter } from "react-router-dom";
import { AppRoutes } from "./router";
import { I18nextProvider } from "react-i18next";
import i18n from "./i18n";
import { FinanceProvider } from "@/context/FinanceContext";
import LoginGate from "@/components/auth/LoginGate";

function App() {
  return (
    <LoginGate>
      <I18nextProvider i18n={i18n}>
        <FinanceProvider>
          <BrowserRouter basename={__BASE_PATH__}>
            <AppRoutes />
          </BrowserRouter>
        </FinanceProvider>
      </I18nextProvider>
    </LoginGate>
  );
}

export default App;
