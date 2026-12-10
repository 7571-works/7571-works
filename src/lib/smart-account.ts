import { isAddress } from "viem";
export const accountAbi = [
  {type:"function",name:"accountId",stateMutability:"view",inputs:[],outputs:[{type:"string"}]},
  {type:"function",name:"supportsExecutionMode",stateMutability:"view",inputs:[{type:"bytes32",name:"mode"}],outputs:[{type:"bool"}]},
  {type:"function",name:"supportsModule",stateMutability:"view",inputs:[{type:"uint256",name:"moduleTypeId"}],outputs:[{type:"bool"}]},
] as const;
export const moduleNames = ["Validators", "Executors", "Fallback handlers", "Hooks"];
export function parseAccountQuery(params: URLSearchParams) {
  const address = params.get("address") || "";
  const chain = Number(params.get("chain"));
  if (!isAddress(address) || ![1,8453,42161].includes(chain)) throw new Error("Enter a valid EVM address and select a supported network.");
  return {address: address as `0x${string}`,chain};
}
export function capability(result: PromiseSettledResult<unknown>) {
  return result.status === "fulfilled" && typeof result.value === "boolean" ? result.value : null;
}
