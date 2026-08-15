import { useColorMode } from "@chakra-ui/react"
import { useRouter } from "next/router"
import { ProSidebarProvider } from "react-pro-sidebar"
import { FrontbackedProvider } from "use-frontbacked"
import { USE_FRONTBACKED_CONFIG } from "./app-config"
import { PaystackDepositProvider } from "./components/widgets/PaystackDeposit/usePaystackDeposit"

interface AfterStyleProvider {
    children: any
}
const AfterStyleProvider: React.FC<AfterStyleProvider> = ({ children }) => {
    const router = useRouter()
    const { colorMode } = useColorMode()
    
    return (
        <ProSidebarProvider>
            <FrontbackedProvider isDarkMode={colorMode === "dark"} disableBlockchainPoll={true}
            enableLog={true} config={USE_FRONTBACKED_CONFIG}>
                <PaystackDepositProvider>
                    {children}
                </PaystackDepositProvider>
            </FrontbackedProvider>
        </ProSidebarProvider>
    )
}

export default AfterStyleProvider