import { useEffect, useState, useMemo } from 'react';
import { useRouter } from 'next/router';
import { useFrontbacked } from 'use-frontbacked';
import { Box, VStack, Heading, Text, Spinner, useToast, Button, HStack } from '@chakra-ui/react';
import { FaHome, FaPaintBrush, FaSignInAlt, FaSignOutAlt, FaTools } from 'react-icons/fa';
import AppPageBody from '@/components/pages/AppPageBody';
import Card from '@/components/widgets/Card';
import usePaystackDeposit from '@/components/widgets/PaystackDeposit/usePaystackDeposit';
import { amountFormatDefault } from '@/utils/f';
import useToolsSelector from '@/hooks/useToolsSelector';
import { APP_NAME, APP_DESCRIPTION, URL_BASE, FIREBASE_FUNCTION_API_BASE_URL } from '@/app-config';
import { Menu } from '@/components/PageBody/index.types';
import CuteButton from '../components/widgets/CuteButton';
import ReportButton from '../components/widgets/Report';
import PendingDepositsConfirmation from '../components/tools/PendingDepositsConfirmation';
import useAdminInfoPermission from '../hooks/useAdminInfoPermission';
import Swal from 'sweetalert2';
import useColorValue from '../hooks/useColorValue';

function unscramble(encoded: string, key: string) {
  const decoded = atob(encoded);
  let result = "";

  for (let i = 0; i < decoded.length; i++) {
    const charCode = decoded.charCodeAt(i) ^ key.charCodeAt(i % key.length);
    result += String.fromCharCode(charCode);
  }

  return result;
}

const WalletPage = () => {
  const router = useRouter();
  const { user, signIn, signOut, authLoading, aff_pct } = useFrontbacked();
  const { balanceInUsd } = usePaystackDeposit();
  const { showTools } = useToolsSelector();
  const [loading, setLoading] = useState(false);
  const { onPaystackOpen } = usePaystackDeposit();

  useEffect(() => {
    const { fcr_ref } = router.query;

    if (fcr_ref && user) {
      const storedPayCode = localStorage.getItem("fincra_pay_code");
      const storedPayAmount = localStorage.getItem("fincra_pay_amount");
      const storedPayCurrency = localStorage.getItem("fincra_pay_currency");

      const unscrambled = unscramble(fcr_ref as string, "k9XvT2qP8mZrL4sWcY7HnD5bFjUeA1Q");

      if (unscrambled === storedPayCode && storedPayAmount && storedPayCurrency) {
        setLoading(true);
        user.getIdToken().then((authToken) => {
          fetch(`${FIREBASE_FUNCTION_API_BASE_URL}/log_fincra_deposit`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Authorization": `${authToken}`
            },
            body: JSON.stringify({
              payment_reference: unscrambled,
              amount: parseFloat(storedPayAmount as string),
              currency: storedPayCurrency as string
            })
          })
            .then(res => {
              if (!res.ok) throw new Error("Server error");
              return res.json();
            })
            .then(() => {
              // Successfully logged, redirect
              //console.log("logged");
            })
            .catch(error => {
              console.error("Post-payment error:", error);
            })
            .finally(() => {
              setLoading(false);
            });
        });
      }
    } else if(!authLoading && !user) {
      router.replace("/")
    }
  }, [router.query, user, authLoading]);

  const allTools: Menu[] = [
    {
      title: "Select AI",
      forceMobileDisplay: true,
      onClick: () => {
        showTools(null)
      },
      onIcon: () => {
          return <FaTools />
      }
    }
  ]

    const { isToolsEditor } = useAdminInfoPermission()
      const menu = useMemo(() => {
        let menuArray = allTools;
        if (isToolsEditor) {
          menuArray.push({
              title: "Tool Editor",
              forceMobileDisplay: false,
              href: "/tool-editor",
              onIcon: () => {
                  return <FaPaintBrush />
              }
          });
        }
        if(!authLoading && user) {
          menuArray.push({
              title: "Sign Out",
              forceMobileDisplay: true,
              onClick: () => {
                Swal.fire({
                  title: "Sign Out",
                  text: "Are you sure you want to sign out?",
                  icon: "warning",
                  confirmButtonText: "Yes",
                  cancelButtonText: "No",
                  showCancelButton: true
                })
                .then(result => {
                  if(result.isConfirmed) {
                    signOut()
                    .then(() => {
    
                    })
                    .catch(e =>{
    
                    })
                  }
                })
              },
              onIcon: () => {
                  return <FaSignOutAlt />
              }
          })
    
        } else if(!authLoading && !user) {
          menuArray.push({
            title: "Sign Up/In",
            forceMobileDisplay: true,
            onClick: () => {
              signIn("Sign Up here to use Frontbacked", "Sign In here to use Frontbacked")
              .then(() => {
    
              })
              .catch(e =>{
    
              })
            },
            onIcon: () => {
                return <FaSignInAlt />
            }
          })
        }
    
        return menuArray;
      }, [authLoading, isToolsEditor, user]);

  return (
    <AppPageBody
      appName={APP_NAME}
      title="My Wallet"
      description={APP_DESCRIPTION}
      image={`${URL_BASE}/logo.png`}
      navMenu={menu}
      sideBarMenu={[]} mobileShowSideBarAsBottomNav={false}
      bg={useColorValue("homeBg2.light", "homeBg2.dark")} pageLoading={authLoading}
    >
      <VStack spacing={8} mt={8} align="center" w="100%">
        <Card w={{ base: "90%", md: "500px" }} p={8}>
          <Heading size="lg" mb={6} textAlign="center">Wallet Balance</Heading>
          <HStack justifyContent="center" mb={2}>
            <Text as="div">{user?.email}</Text>
          </HStack>

          {loading ? (
            <VStack spacing={4}>
              <Spinner size="xl" color="green.500" />
              <Text>Verifying payment...</Text>
            </VStack>
          ) : (
            <VStack spacing={6} align="stretch">
              <Box>
                <Text fontSize="sm" display="flex" justifyContent="center" alignItems="center">
                  <Text mr={2} fontSize="12px">Having trouble with a recent deposit?</Text>
                  <ReportButton title="Report Deposit Issue" />
                </Text>
              </Box>

              <Box p={4} borderRadius="md" bg="green.50" border="1px solid" borderColor="green.200">
                <Text fontSize="sm" color="gray.600">Current Balance</Text>
                <Text fontSize="2xl" fontWeight="bold" color="green.600">
                  &#8358;{amountFormatDefault(balanceInUsd)}
                </Text>
              </Box>
              <PendingDepositsConfirmation />
              
              <HStack justifyContent="flex-end">
                <CuteButton bg="orange.600" leftIcon={<FaTools />} mr="2" onClick={() => {
                  showTools(null);
                }}>
                  Tools
                </CuteButton>
                <CuteButton bg="green.600" leftIcon={<FaTools />} onClick={() => {
                  onPaystackOpen();
                }}>
                  Deposit
                </CuteButton>
              </HStack>
            </VStack>
          )}
        </Card>
      </VStack>
    </AppPageBody>
  );
};

export default WalletPage;
