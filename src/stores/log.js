import { pinia } from "../globals.js";
import { getDateTime } from "../utils/dom.js";

export const useLogStore = pinia.defineStore("logStore", {
  state: () => ({
    logList: []
  }),
  actions: {
    addLog(message, type) {
      this.logList.push({
        message,
        time: getDateTime(),
        type
      });
    }
  }
});
