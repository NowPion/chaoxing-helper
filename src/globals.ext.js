import * as VueModule from "vue";
import * as PiniaModule from "pinia";
import * as RxjsModule from "rxjs";
import * as RxjsOperators from "rxjs/operators";
import md5Fn from "blueimp-md5";
import ElementPlusDefault from "element-plus";

const rxjsCombined = { ...RxjsModule, operators: RxjsOperators };

export {
  VueModule as vue,
  PiniaModule as pinia,
  rxjsCombined as rxjs,
  md5Fn as md5,
  ElementPlusDefault as ElementPlus
};
