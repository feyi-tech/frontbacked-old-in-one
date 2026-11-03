import { HStack, Icon, Text } from "@chakra-ui/react";
import { FaArrowRight, FaGlobe } from "react-icons/fa";

export const NEW_SITE_HREF = "/dashboard";

export function NewSiteBadge() {
  return (
    <HStack as="span" display="inline-flex" spacing={2} px={3} py={1.5}
      borderRadius="full" border="1px solid #6ee7b7" bg="#d1fae5" color="#065f46"
      fontSize="sm" fontWeight="700" whiteSpace="nowrap">
      <Icon as={FaGlobe} aria-hidden="true" />
      <Text as="span">New Site</Text>
      <Icon as={FaArrowRight} boxSize={3} aria-hidden="true" />
    </HStack>
  );
}

export const newSiteMenu = {
  title: "New Site",
  href: NEW_SITE_HREF,
  nativeNavigation: true,
  forceMobileDisplay: false,
  onTitle: () => <NewSiteBadge />,
};
