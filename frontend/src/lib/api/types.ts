export type Product={id:number;name:string;slug:string;description:string;fulfilment_type:"IN_STOCK"|"MADE_TO_ORDER"|"SPECIAL_ORDER"|"PRE_ORDER";lead_time_text:string;variants:{id:number;sku:string;colour:string;size:string;price_ngn:number}[]};
export type Page<T>={count:number;next:string|null;previous:string|null;results:T[]};
