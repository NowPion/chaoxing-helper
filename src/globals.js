import * as RxjsModule from "rxjs";
import * as RxjsOperators from "rxjs/operators";
import md5Fn from "blueimp-md5";

const rxjsCombined = { ...RxjsModule, operators: RxjsOperators };

export {
  rxjsCombined as rxjs,
  md5Fn as md5
};
