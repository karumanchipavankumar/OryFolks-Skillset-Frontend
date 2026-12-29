import { PublicClientApplication } from "@azure/msal-browser";

const clientId = import.meta.env.VITE_AZURE_CLIENT_ID || "PLACEHOLDER_CLIENT_ID";
const tenantId = import.meta.env.VITE_AZURE_TENANT_ID || "common";

export const msalConfig = {
    auth: {
        clientId: clientId,
        authority: `https://login.microsoftonline.com/${tenantId}`,
        redirectUri: window.location.origin,
    },
    cache: {
        cacheLocation: "sessionStorage",
        storeAuthStateInCookie: false,
    }
};

export const loginRequest = {
    scopes: ["User.Read"],
    prompt: "select_account"
};

export const msalInstance = new PublicClientApplication(msalConfig);
