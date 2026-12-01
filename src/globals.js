/* global Vue, Pinia, rxjs, md5, ElementPlus */
const _Vue = typeof Vue !== "undefined" ? Vue : globalThis.Vue;
const _Pinia = typeof Pinia !== "undefined" ? Pinia : globalThis.Pinia;
const _rxjs = typeof rxjs !== "undefined" ? rxjs : globalThis.rxjs;
const _md5 = typeof md5 !== "undefined" ? md5 : globalThis.md5;
const _ElementPlus = typeof ElementPlus !== "undefined" ? ElementPlus : globalThis.ElementPlus;

export {
  _Vue as vue,
  _Pinia as pinia,
  _rxjs as rxjs,
  _md5 as md5,
  _ElementPlus as ElementPlus
};
