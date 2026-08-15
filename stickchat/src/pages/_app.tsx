import "@/compos/styles/globals.css";
import type { AppProps } from "next/app";
import { PageLoadStateProvider } from "../hooks/usePageLoadState";
import theme from "../theme";
import { UrlProvider } from "../hooks/useUrlQuery";
import { ChakraProvider } from "@chakra-ui/react";

export default function App({ Component, pageProps }: AppProps) {

  return (
    <PageLoadStateProvider>
        <UrlProvider>
          <ChakraProvider>
            <Component {...pageProps} />
          </ChakraProvider>
        </UrlProvider>
    </PageLoadStateProvider>
  )

  return <Component {...pageProps} />;
}
