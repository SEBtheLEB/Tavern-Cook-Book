import "dotenv/config";
import { createApp } from "./app.js";

const port = Number(process.env.PORT || 5174);

createApp().listen(port, "127.0.0.1", () => {
  console.log(`The Tavern Cook Book backend is running on http://127.0.0.1:${port}`);
});
