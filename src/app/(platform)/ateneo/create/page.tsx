"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createAteneoGroup } from "@/lib/api/ateneo";
import { TopBar } from "../../_components/TopBar";
import { navItems } from "../../_lib/constants";
import { AteneoGroupForm, type GroupFormValues } from "../_components/AteneoGroupForm";

export default function AteneoCreateGroupPage() {
  const router = useRouter();

  const createGroup = async (values: GroupFormValues) => {
    const rules = values.rules
      .split("\n")
      .map((item) => item.trim())
      .filter(Boolean);

    const response = await createAteneoGroup({
      name: values.name.trim(),
      description: values.description.trim(),
      icon: values.iconId,
      isOfficial: values.isOfficialGroup,
      rules,
      createTopicsMode: values.createTopicsMode,
      commentsMode: values.commentsMode
    });

    toast.success("Grupo creado");
    router.push(`/ateneo/groups/${encodeURIComponent(response.data.group.id)}`);
  };

  return (
    <AteneoGroupForm
      topBar={<TopBar navItems={navItems} />}
      title="Nuevo grupo"
      submitLabel="Crear"
      submittingLabel="Creando..."
      submitErrorMessage="No pudimos crear el grupo."
      backHref="/ateneo"
      backLabel="Volver a explorar grupos"
      onSubmit={createGroup}
    />
  );
}
