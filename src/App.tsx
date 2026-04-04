import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";

function App() {
  const [greetMsg, setGreetMsg] = useState("");
  const [name, setName] = useState("");

  async function greet() {
    setGreetMsg(await invoke<string>("greet", { name }));
  }

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-gray-900 text-white gap-4">
      <h1 className="text-4xl font-bold">🐉 EdgePet</h1>
      <p className="text-gray-400 text-sm">步驟 2 骨架驗證頁面</p>
      <div className="flex gap-2">
        <input
          className="px-3 py-2 rounded bg-gray-800 border border-gray-600 text-white outline-none focus:border-purple-500"
          placeholder="輸入名字..."
          value={name}
          onChange={(e) => setName(e.currentTarget.value)}
          onKeyDown={(e) => e.key === "Enter" && greet()}
        />
        <button
          className="px-4 py-2 bg-purple-600 hover:bg-purple-500 rounded font-medium transition-colors"
          onClick={greet}
        >
          打招呼
        </button>
      </div>
      {greetMsg && (
        <p className="text-green-400 bg-gray-800 px-4 py-2 rounded">{greetMsg}</p>
      )}
    </div>
  );
}

export default App;
