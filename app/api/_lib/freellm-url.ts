import {serviceUrl} from './service-url';
export function freeLlmBase(value:string,development:boolean,allowedHosts:string){
 const u=new URL(value);
 if(u.username||u.password||u.search||u.hash)throw Error('UNSAFE_AI_URL');
 if(development&&u.hostname==='127.0.0.1'&&u.protocol==='http:'&&u.port==='31415'&&u.pathname.replace(/\/$/,'')==='/v1')return u.toString().replace(/\/$/,'');
 return serviceUrl(value,allowedHosts).toString().replace(/\/$/,'');
}
