import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MODALIDADES_DYNAMIC_SLUGS, isModalidadesDynamicRouteSlug } from "@/lib/modalidades-content";
import { ModalidadeLandingTemplate, generateModalidadeLandingMetadata } from "@/components/modalidades/ModalidadeLandingTemplate";

type Params = Promise<{ slug: string }>;

export async function generateStaticParams() {
  return MODALIDADES_DYNAMIC_SLUGS.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  if (!isModalidadesDynamicRouteSlug(slug)) return {};
  return generateModalidadeLandingMetadata(slug);
}

export default async function ModalidadePage({ params }: { params: Params }) {
  const { slug } = await params;
  if (!isModalidadesDynamicRouteSlug(slug)) notFound();
  return <ModalidadeLandingTemplate slug={slug} />;
}
