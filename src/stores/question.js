const stateListeners = new Set();

const notify = () => {
  stateListeners.forEach((fn) => fn());
};

const questionStore = {
  questionList: [],
  addQuestion: (question) => {
    questionStore.questionList.push(question);
    notify();
  },
  clearQuestion: () => {
    questionStore.questionList = [];
    notify();
  },
  notify
};

export const onQuestionChange = (listener) => {
  stateListeners.add(listener);
  return () => stateListeners.delete(listener);
};

export const useQuestionStore = () => questionStore;
