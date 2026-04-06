import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import ReminderPopupWindow from "./components/ReminderPopupWindow";
import "./index.css";

const isPopup = new URLSearchParams(window.location.search).has('popup');

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    {isPopup ? <ReminderPopupWindow /> : <App />}
  </React.StrictMode>
);
