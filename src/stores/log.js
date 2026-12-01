import { getDateTime } from "../utils/dom.js";

const MAX_LOGS = 100;
const stateListeners = new Set();

const stripHtml = (msg) => String(msg ?? "").replace(/<[^>]+>/g, "").trim();

const logStore = {
  logList: [],
  addLog(message, type = "primary") {
    this.logList.push({
      message: stripHtml(message),
      time: getDateTime(),
      type
    });
    if (this.logList.length > MAX_LOGS) {
      this.logList.splice(0, this.logList.length - MAX_LOGS);
    }
    stateListeners.forEach((fn) => fn());
  },
  clearLog() {
    this.logList = [];
    stateListeners.forEach((fn) => fn());
  }
};

export const onLogChange = (listener) => {
  stateListeners.add(listener);
  return () => stateListeners.delete(listener);
};

export const useLogStore = () => logStore;
