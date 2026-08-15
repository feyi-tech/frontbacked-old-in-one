import { Image, Box, Text } from '@chakra-ui/react';
import { getUrl, isImage, isPdf } from './utils';

interface UrlPreviewProps {
  src: File | string;
  [x: string]: any
}


export default function UrlPreview({ src, ...props }: UrlPreviewProps) {

  if (isPdf(src)) {
    return <Image src={`/assets/images/pdf.svg`} alt="" maxH="250px" objectFit="contain" overflow="hidden" {...props} />;
    /*
    return (
      <Box w="100%" h="250px" border="1px solid #ccc" borderRadius="md" overflow="hidden" {...props} pos="relative">
        <Box
          position="absolute"
          top="0"
          left="0"
          width="100%"
          height="100%"
          zIndex="1"
          cursor="pointer"
        />
        <Box as="iframe" cursor="pointer" overflow="hidden"
          src={getUrl(src)}
          width="100%"
          height="100%"
          style={{ border: 'none' }}
          title="PDF Preview"
          className="url-preview"
        />
      </Box>
    );*/
  }

  if (isImage(src)) {
    return <Image src={getUrl(src)} alt="" maxH="250px" objectFit="contain" overflow="hidden" {...props} />;
  }

  return <Image src={"/assets/images/file.svg"} alt="" maxH="250px" objectFit="contain" overflow="hidden" {...props} />;
}