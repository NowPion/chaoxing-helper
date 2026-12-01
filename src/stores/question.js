import { pinia } from "../globals.js";

export const useQuestionStore = pinia.defineStore("questionStore", {
  state: () => ({
    questionList: []
  }),
  actions: {
    addQuestion(question) {
      this.questionList.push(question);
    },
    clearQuestion() {
      this.questionList = [];
    }
  }
});
