import { Coins } from "../components/types";
import { LIB_LOGO, BNB_LOGO, ETH_LOGO,  } from "./base64Images"


export const FIREBASE_CONFIG: {[x: string]: any} = {
    apiKey: "AIzaSyBykIOPWfKmDrAC6jly4p1Hl_NsaRSntFo",
    authDomain: "my-project-223a2.firebaseapp.com",
    projectId: "my-project-223a2",
    storageBucket: "my-project-223a2.appspot.com",
    messagingSenderId: "121945247533",
    appId: "1:121945247533:web:408269d255291ea70b8da4",
    measurementId: "G-2L4CPV9S32"
}

export const PROMISE_ID = {
    signIn: "signIn",
    getAccessToken: "getAccessToken",
    deposit: "deposit",
    downloadType: "downloadType",
    requestPayment: "requestPayment",
    creditTransfer: "creditTransfer"
}

export const IS_TEST = false
//export const SERVER_BASE_URL_TEST = "https://server.frontbacked.com"//"http://localhost:3001"
//export const SERVER_BASE_URL_LIVE = "https://server.frontbacked.com"
export const PRECISION = 5
export const SDK_RETRY_INTERVAL_MINS = 0.2
export const PRICE_FETCH_INTERVAL_MINS = 10
export const MIN_BLOCK_CHECK_INTERVAL_SECONDS = 5;
export const MIN_REFERAAL_WITHDRAWAL = 20;

export const SDK_NAME = "APP"
export const SDK_SITE = "https://frontbacked.com"
export const STORE_FRAME_ID = `${SDK_NAME}_storeframe`

export const STORAGE_KEYS = {
    ENABLED_LOG: `${SDK_NAME}_ENABLED_LOG`,
    SDK_CONFIG: `${SDK_NAME}_SDK_CONFIG`,
    DOC_RULES: `${SDK_NAME}_DOC_RULES`,
    LAST_DEPOSIT_BLOCK_NUMBER: `${SDK_NAME}_LAST_DEPOSIT_BLOCK_NUMBER`,
    LAST_LOGIN_MILLI: `${SDK_NAME}_LAST_LOGIN_MILLI`,
    LAST_USD_BALANCE: `${SDK_NAME}_LAST_USD_BALANCE`,
    USER: `${SDK_NAME}_USER`
}
export const LOGO_PATH = LIB_LOGO
export const MAX_RISKY_OPERATION_LOGIN_AGE_IN_SECONDS = 300
export const REF_PCT = 20
export const ERROR_X = "An error occurred. Please try again later."