import React, { useState } from 'react';
import Script from 'next/script';
import { FIREBASE_FUNCTION_API_BASE_URL, PAYSTACK_PK } from '@/root/src/app-config';
import { useFrontbacked } from 'use-frontbacked';
import Swal from 'sweetalert2';
import {
  Box,
  Heading,
  Input,
  Button,
  VStack,
  useToast,
  Text,
} from '@chakra-ui/react';
import ModalPop from '../ModalPop';
import { User } from 'firebase/auth';
import axios from 'axios';
import InputBox from '../InputBox';
import Quote from '../Quote';
import { amountFormatDefault, amountFormatNoDecimals } from '@/root/src/utils/f';
import usePaystackBalance from './usePaystackBalance';
import PendingDepositsConfirmation from '../../tools/PendingDepositsConfirmation';
import ReportButton from '../Report';

declare global {
  interface Window {
    PaystackPop: any;
  }
}

interface PaystackDepositProps {
  defaultAmount?: string;
  onClose: () => void;
  onSuccess?: () => void;
  onError?: (error?: Error) => void;
}

interface WemaDetails {
  amount: number,
  expiry: Date,
  bankName: string,
  bankAccountNumber: string,
  bankAccountName: string
}

const PAYMENT_DISABLED = false;
const PaystackDeposit: React.FC<PaystackDepositProps> = ({ defaultAmount, onClose, onSuccess, onError }) => {
  const [amount, setAmount] = useState<string>(defaultAmount || '');
  const [fullName, setFullName] = useState<string>(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("paystackFullName") || "";
    }
    return "";
  });
  const [fullnameError, setFullnameError] = useState<string>('');

  const [currency, setCurrency] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const { user, signIn, db } = useFrontbacked();
  const {balanceInUsd } = usePaystackBalance();
  const toast = useToast();

  const [wemaDetails, setWemaDetails] = useState<WemaDetails>()

  const logPaystackTx = (user: User, payment_reference: string) => {
    return new Promise((resolve, reject) => {
        user.getIdToken().then((authToken) => {
            axios.post(`${FIREBASE_FUNCTION_API_BASE_URL}/log_paystack_deposit`, {
                payment_reference
            },
            {
              headers: {
                Authorization: authToken,
              },
            })
            .then((result) => {
                resolve(result.data)
            })
            .catch((error: any) => {
                reject(error?.response?.data || {error: error?.message})
            })
        });
    })
  }

  const handleFullNameChange = (name: string) => {
    name = name.replace(/\"/g, "")
    setFullName(name);
    if (typeof window !== "undefined") {
      localStorage.setItem("paystackFullName", name);
    }
  };

  function sanitizeAmount(input: any) {
    if (typeof input !== 'string') input = String(input);

    // Remove all characters except digits and the first decimal point
    const cleaned = input
      .replace(/[^\d.]/g, '')     // remove all except digits and .
      .replace(/(\..*?)\..*/g, '$1'); // keep only first decimal if multiple

    // Parse the number and remove decimals
    const amount = parseFloat(cleaned);

    // Return whole number without decimals
    return isNaN(amount) ? 0 : amount;//Math.floor(amount);
  }

  const handlePay = async () => {
    setFullnameError("")
    if(PAYMENT_DISABLED) {
      Swal.fire('Payment Disabled', 'Payment is temporarily disabled for maintenance. Please try again later.', 'info');
      return
    }

    if(loading) return

    var amt = sanitizeAmount(amount)

    if (!amt) {
      Swal.fire('Error', 'Please enter a valid numeric amount.', 'error');
      return;
    }
        
    if (amt < 1000) {
      Swal.fire('Error', 'The minimum deposit is 1000 naira.', 'error');
      return;
    }

    if (!fullName || fullName.length == 0) {
      Swal.fire('Error', 'Please enter a your full name.', 'error');
      return;
    }

    if ((fullName || "").trim().split(" ").length < 2) {
      const error = 'Please enter your full name. Your fullname is both your first name and surname. Example "Emeka Oladele"'
      setFullnameError(error)
      Swal.fire('Error', error, 'error');
      return;
    }

    if(!db) {
        Swal.fire({
            icon: 'error',
            text: 'Initialization not complete. Please try again in a few seconds.',
        })
        return;
    }

    if (!user) {
      Swal.fire({
        icon: 'error',
        text: 'Please sign in or sign up first',
      }).then(() => {
        signIn(
          'Please sign in first to make a deposit.',
          'Please sign up first to make a deposit.'
        )
          .then(() => {
            handlePay(); // Retry payment after sign-in
          })
          .catch((e) => {
            Swal.fire({
              icon: 'error',
              text: e?.message || 'Sign in failed',
            });
          });
      });
      return;
    }

    setLoading(true)

    const paystackAmount = amt;//parseInt(amount, 10);// * 100;

    //const reference = doc(collection(db, "paystack_transactions")).id.toUpperCase()

    const currency_symbol = "NGN";
    const getFincraCheckoutUrl = (): Promise<{link: string, payCode: string}> => {
      return new Promise((resolve, reject) => {
        user.getIdToken().then((authToken) => {
            axios.post(`${FIREBASE_FUNCTION_API_BASE_URL}/fincra-checkout-link`, {
              amount: paystackAmount, 
              currency: currency_symbol, 
              customer: {
                name: fullName,
                email: user.email
              },
              defaultPaymentMethod: "bank_transfer",
              paymentMethods: [
                  "bank_transfer",
                  "card"
              ],
              redirectUrl: `https://talkmoni.com/payment-completed/`
            },
            {
              headers: {
                Authorization: authToken,
              },
            })
            .then((result) => {
                resolve(result.data)
            })
            .catch((error: any) => {
                reject(error?.response?.data || {error: error?.message})
            })
        });
      })
    }

    const checkoutLink = await getFincraCheckoutUrl();
    if (typeof window !== "undefined") {
      localStorage.setItem("fincra_pay_code", checkoutLink.payCode);
      localStorage.setItem("fincra_pay_amount", `${paystackAmount}`);
      localStorage.setItem("fincra_pay_currency", currency_symbol);
    }
    window.location.href = checkoutLink.link;

    /*
    let token;
    try {
      token = await user.getIdToken();

    } catch(e) {
      Swal.fire({
        icon: 'error',
        text: 'Failed to get your authentication infos.',
      })
      setLoading(false)
      return;
    }

    const redr = `https://goalcards.store/finc-flow?name=${encodeURIComponent(fullName)}&amount=${paystackAmount}&email=${user.email}&token=${token}`
    window.location.href = redr*/
  };
  
  return (
    <>
    {/*
      <Script
        src="https://js.paystack.co/v1/inline.js"
        strategy="afterInteractive"
      />*/}
      {
        !wemaDetails?
        <ModalPop title={`Make a Deposit`} subtitle={user?.email || "jj"} isOpen={true} onClose={onClose}>
          <VStack spacing={2}>
            <PendingDepositsConfirmation />
            <Text fontWeight="bold">
              Current Balance: <Text as="span" color="green.500">&#8358;{amountFormatDefault(balanceInUsd)}</Text>
            </Text>
              <Box>
                <Text fontSize="sm" display="flex" justifyContent="center" alignItems="center">
                  <Text mr={2} fontSize="12px">Having trouble with a recent deposit?</Text>
                  <ReportButton title="Report Deposit Issue" />
                </Text>
              </Box>
              <InputBox
                  type={InputBox.TYPES.text}
                  title="Enter Amount (₦)"
                  placeholder="50000"
                  value={amount}
                  numberDecimals={0}
                  onChange={(e) => setAmount(e)}
                  helperText={
                  <>
                    {null}
                    {
                      PAYMENT_DISABLED?
                      <Text fontWeight="bold" fontSize="13px">
                        <Text as="span" color="red.500">Payment is temporarily disabled for maintenance. Please try again later.</Text>
                      </Text> : "Enter the amount to deposit in naira."
                    }
                  </>
                }
              />

              <InputBox
                type={InputBox.TYPES.text}
                title="Enter your Full Name"
                placeholder="Emeka Oladele"
                value={fullName}
                onChange={handleFullNameChange}
                helperText={<Text fontSize="sm" color="gray.500">Enter your full name in order to process your payment.</Text>}
                errorMessage={fullnameError}
              />

              <Button
              isLoading={loading}
              colorScheme="green"
              width="full"
              fontStyle={loading? "italic" : "normal"}
              cursor={loading? "not-allowed" : "pointer"}
              opacity={loading? 0.7 : 1}
              onClick={handlePay}
              >
                { loading? "Please wait..." : "Deposit Now" }
              </Button>
              <Button variant="ghost" width="full" onClick={onClose}>
                Cancel
              </Button>
          </VStack>
        </ModalPop>
        :
        <ModalPop title={`Payement Details`} isOpen={true} onClose={() => {
          Swal.fire({
            icon: "warning",
            title: "Close Payment",
            text: "Are you sure you want to close the payment window?",
            showConfirmButton: true,
            showCancelButton: true,
            confirmButtonText: "Yes",
            cancelButtonText: "No, Don't Close it."
          })
          .then((r) => {
            if(r.isConfirmed && onClose) onClose()
          })
        }}>
          <VStack spacing={4}>
              <Quote status="info">
                  Please transfer exactly { wemaDetails.amount } naira to the below account details.
              </Quote>
              <InputBox
                  type={InputBox.TYPES.number}
                  title="Enter Amount(Naira)"
                  placeholder={`Enter Amount in Naira`}
                  value={amount}
                  numberDecimals={0}
                  onChange={(e) => setAmount(e)}
                  helperText={
                      <Text as="div" p="0px !important" m="0px !important" fontWeight="bold">Current Balance: <Text as="div" color="green.500" p="0px !important" m="0px !important" display="inline">&#8358;{amountFormatDefault(balanceInUsd)}</Text></Text>
                  }
              />
              <Button
              isLoading={loading}
              colorScheme="green"
              width="full"
              fontStyle={loading? "italic" : "normal"}
              cursor={loading? "not-allowed" : "pointer"}
              opacity={loading? 0.7 : 1}
              onClick={handlePay}
              >
                { loading? "Please wait..." : "Deposit Now" }
              </Button>
              <Button variant="ghost" width="full" onClick={onClose}>
                Cancel
              </Button>
          </VStack>
        </ModalPop>
      }


    </>
  );
};

export default PaystackDeposit;