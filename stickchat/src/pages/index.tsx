import Head from "next/head";
import Chat, { ChatStateBox } from "../components/Chat";
import useUrlQuery from "../hooks/useUrlQuery";
import { Box, Text } from "@chakra-ui/react";
import Script from "next/script";
import { useEffect } from "react";
import Loading from "../components/widgets/Loading";
import useLang from "../components/Chat/hooks/useLang";

/*
export async function getServerSideProps({ res }) {
  res.setHeader('Content-Security-Policy', 'frame-ancestors http://bank.fb.local');

  return { props: {} }
}*/

export default function Home() {
  const q = useUrlQuery()

  const colorAccent = undefined//"#03a84e"
  const colorSender = undefined
  const colorRecipient = undefined

  const { t } = useLang(q?.lang as any)
  
  return (
    <>
      <Head>
        <title>{t("chat_title")}</title>
        <meta name="description" content={t("chat_desc")} />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="icon" href="/favicon.ico" />
      </Head>
      {
        !q?.c?
        <ChatStateBox>
          <Box>
            <Loading type={Loading.TYPES.threeDots} color="blue" />
            <Text color="#bfbfbf" fontSize="1.2rem" fontStyle="italic">{t("please_wait")}</Text>
          </Box>
        </ChatStateBox>
        :
        <Chat 
          clientId={q?.c as any} adminKey={q.k as any} 
          colorAccent={colorAccent} colorSender={colorSender} 
          colorRecipient={colorRecipient} borderRadius={6} 
          lang={q?.lang as any}
        />
      }
    </>
  );
}
