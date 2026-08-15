import { Flex, HStack, Text, useColorModeValue } from "@chakra-ui/react"
import Card from "../widgets/Card"
import CuteButton from "../widgets/CuteButton"
import { getStatusColor } from "../shipview/utils"
import { FaMoneyBill, FaVideo, FaTelegramPlane, FaWallet } from "react-icons/fa"
import { useFrontbacked } from "use-frontbacked"
import { TELEGRAM_COLOR, Tool } from "../../app-config"
import LoadingView from "../widgets/LoadingView"
import useHideForScreenshot from "../../hooks/useHideForScreenshot"
import SPView from "./SPView"
import useToolsSelector from "../../hooks/useToolsSelector"
import usePaystackPendingDeposits from "../widgets/PaystackDeposit/usePaystackPendingDeposits"
import PendingDepositsConfirmation from "./PendingDepositsConfirmation"
import usePaystackDeposit from "../widgets/PaystackDeposit/usePaystackDeposit"
import ReportButton from "../widgets/Report"


interface FormContainer {
    tool?: Tool | null,
    maxHeaderWidth: any,
    children: any,
    hideContents?: boolean
}
const FormContainer: React.FC<FormContainer> = ({ tool, maxHeaderWidth, hideContents, children }) => {
    const bg = useColorModeValue('/res/images/patterns/herringbone.png', '/res/images/patterns/herringbone-dark.png')
    const { 
        group_link, user, signIn
    } = useFrontbacked();
    const { onPaystackOpen } = usePaystackDeposit()

    const { 
        unconfirmedDepositsCount,
        balancePendingInUsd,
    } = usePaystackPendingDeposits();

    const { showTutorial } = useToolsSelector()
    
    const { showTools } = useToolsSelector()
    
      
    

    useHideForScreenshot(".sp-view")

    const deposit = () => {
        if(user) {
            onPaystackOpen()

        } else {
            signIn("Please sign in to fund your wallet", "Please sign up to fund your wallet")
            .then(user => {})
            .catch((e: any) => {})
        }
    }

    if(!tool) return <LoadingView title="Loading form..." />
    return (
        <Flex
            id="form-container"
            w="100%"
            height="100%"
            overflowY="auto"
            justifyContent="center"
            mt="0px !important"
            backgroundImage={`url(${bg})`}
            bgRepeat="repeat"
            bgSize="auto"
            bgPosition="center"
            position="relative"
        >
            <Flex w="100%" pos="absolute" justifyContent="center" h="auto" flexDirection="column"
            px={{ base: "1rem", md: "2.375rem" }}
            pt={{ base: "2rem", md: "2.375rem" }}
            pb="15rem !important">
                {
                    !hideContents?
                    <>
                        <Card w="100%" maxW={maxHeaderWidth} h="auto" mb="0.5rem" mx="auto">
                            <HStack flexWrap="wrap" justifyContent="space-between">
                                {
                                    tool.mobileVideoUrl || tool.desktopVideoUrl || tool.youtube?
                                    <CuteButton onClick={() => {
                                        showTutorial(tool.id)
                                    }} bg={getStatusColor("info")} rightIcon={<FaVideo />}>
                                        Tutorial
                                    </CuteButton>
                                    : null
                                }
                                <CuteButton as="a" href={group_link} target="_blank" bg={TELEGRAM_COLOR} rightIcon={<FaTelegramPlane />}>
                                    Telegram Channel
                                </CuteButton>
                                {
                                    <CuteButton rightIcon={<FaWallet />} status="success" onClick={deposit}>
                                        Fund Wallet
                                    </CuteButton>
                                }
                            </HStack>
                            <PendingDepositsConfirmation />
                        </Card>
                        <Card w="100%" maxW={maxHeaderWidth} h="auto" mb="0.5rem" mx="auto">
                            <Text fontSize="sm" display="flex" flexDirection="column" justifyContent="center" alignItems="center">
                                <Text fontSize="12px" textAlign="center">Having trouble with a recent deposit or anything on the site?</Text>
                                <ReportButton title="Report the Issue" />
                            </Text>
                        </Card>
                    </>
                    : null
                }
                <SPView my={4} mx="auto" />
                {children}
                <SPView my={4} mx="auto" />
            </Flex>
        </Flex>
    )
}

export default FormContainer