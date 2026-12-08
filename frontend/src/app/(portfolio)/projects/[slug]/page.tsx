import {notFound} from "next/navigation"; export default async function ProjectDetail({params}:{params:Promise<{slug:string}>}){const {slug}=await params;void slug;notFound()}
