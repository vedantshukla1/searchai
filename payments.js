/**
 * Razorpay Checkout — create order on server, open modal, verify payment.
 */
function loadRazorpayCheckoutScript() {
  return new Promise((resolve, reject) => {
    if (window.Razorpay) {
      resolve();
      return;
    }
    const existing = document.querySelector('script[src*="checkout.razorpay.com"]');
    if (existing) {
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () => reject(new Error('Failed to load Razorpay')));
      return;
    }
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Failed to load Razorpay checkout'));
    document.head.appendChild(s);
  });
}

async function onPaymentSuccess(planId) {
  clearSimulatedAuth();
  window.userPlan = 'premium';
  alert('Payment successful! You are now a Premium member.');
  if (typeof updateGoProNav === 'function') updateGoProNav(true);
  if (typeof hideUpgradeModal === 'function') hideUpgradeModal();
  if (typeof checkAuth === 'function') await checkAuth();
  if (document.getElementById('page-profile')) {
    window.location.reload();
    return;
  }
  if (window.location.pathname.includes('pricing.html')) {
    window.location.href = 'profile.html';
  }
}

async function startRazorpayCheckout(planId) {
  if (!planId) planId = window.selectedPlanId || 'premium_quarterly';

  const token = typeof getToken === 'function' ? getToken() : localStorage.getItem('token');
  if (!token) {
    alert('Please log in or sign up first to upgrade.');
    window.location.href = typeof loginUrl === 'function' ? loginUrl('pricing.html') : 'login.html?next=pricing.html';
    return;
  }

  window.selectedPlanId = planId;

  let config;
  try {
    const configRes = await fetchAPI('/api/subscription/config');
    config = await configRes.json();
    if (!configRes.ok) throw new Error(config.error || 'Could not load payment config');
  } catch (e) {
    alert(e.message || 'Payment setup error');
    return;
  }

  if (!config.enabled) {
    alert(config.message || 'Online payments are not configured yet. Please contact support.');
    return;
  }

  let order;
  try {
    const orderRes = await fetchAPI('/api/subscription/create-order', {
      method: 'POST',
      body: JSON.stringify({ planId })
    });
    order = await orderRes.json();
    if (!orderRes.ok) throw new Error(order.error || order.message || 'Could not create order');
  } catch (e) {
    alert(e.message || 'Failed to start checkout');
    return;
  }

  let prefill = {};
  try {
    const meRes = await fetchAPI('/api/auth/me');
    if (meRes.ok) {
      const me = await meRes.json();
      if (me.user) {
        prefill = { name: me.user.name || '', email: me.user.email || '' };
      }
    }
  } catch (e) { /* optional */ }

  try {
    await loadRazorpayCheckoutScript();
  } catch (e) {
    alert('Could not load payment gateway. Check your connection and try again.');
    return;
  }

  const options = {
    key: config.keyId,
    amount: order.amount,
    currency: order.currency || 'INR',
    name: 'JobSyncAI',
    description: order.planName || 'Premium subscription',
    order_id: order.orderId,
    prefill,
    theme: { color: '#fbbf24' },
    modal: {
      ondismiss: function () {
        /* user closed checkout */
      }
    },
    handler: async function (response) {
      try {
        const verifyRes = await fetchAPI('/api/subscription/verify', {
          method: 'POST',
          body: JSON.stringify({
            planId,
            razorpayPaymentId: response.razorpay_payment_id,
            razorpayOrderId: response.razorpay_order_id,
            razorpaySignature: response.razorpay_signature
          })
        });
        const data = await verifyRes.json();
        if (!verifyRes.ok) {
          alert(data.error || data.message || 'Payment verification failed');
          return;
        }
        if (data.plan) localStorage.setItem('token_sim_plan', data.plan);
        await onPaymentSuccess(planId);
      } catch (err) {
        alert('Verification error: ' + (err.message || 'Please contact support with your payment ID.'));
      }
    }
  };

  const rzp = new window.Razorpay(options);
  rzp.on('payment.failed', function (resp) {
    const msg = resp.error && resp.error.description ? resp.error.description : 'Payment failed';
    alert(msg);
  });
  rzp.open();
}

window.startRazorpayCheckout = startRazorpayCheckout;
