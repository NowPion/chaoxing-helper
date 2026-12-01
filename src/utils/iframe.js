import { rxjs } from "../globals.js";

const getOperators = () => rxjs.operators || rxjs;

export const getConcatMap = () => getOperators().concatMap;

export class IframeUtils {
  static getIframes(element) {
    return Array.from(element.querySelectorAll("iframe"));
  }

  static getAllNestedIframes(element) {
    const iframes = IframeUtils.getIframes(element);
    if (iframes.length === 0) {
      return rxjs.of([]);
    }
    const { mergeMap, concatAll } = getOperators();
    return rxjs.from(iframes).pipe(
      mergeMap(
        (iframe) => new rxjs.Observable((subscriber) => {
          if (iframe.contentDocument) {
            const iframeDocument = iframe.contentDocument;
            const nestedIframes = IframeUtils.getAllNestedIframes(iframeDocument.documentElement);
            nestedIframes.subscribe((nested) => {
              subscriber.next([iframe, ...nested]);
              subscriber.complete();
            });
          } else {
            subscriber.next([]);
            subscriber.complete();
          }
        })
      ),
      concatAll(),
      rxjs.toArray()
    );
  }
}
